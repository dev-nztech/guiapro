"use server";
import { and, eq, inArray, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao, exigirSessao, hojeIso, type Sessao } from "@/data/sessao";
import { obterProcesso } from "@/data/processos";
import { iniciarProcesso, gerarRecorrentes } from "@/lib/processos-servico";
import { removerArquivo, salvarArquivo, validarArquivo } from "@/lib/arquivos";
import { enviarGuia, smtpConfigurado } from "@/lib/email";
import { aplicarModelo } from "@/lib/modelo-texto";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string>; id?: number } | null;

const dataOk = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const STATUS = ["em_andamento", "concluido", "suspenso", "desistencia"] as const;
type Status = (typeof STATUS)[number];

function atualizar(id?: number) {
  revalidatePath("/processos");
  if (id) revalidatePath(`/processos/${id}`);
}

async function usuarioValido(s: Sessao, id: number | null) {
  if (!id) return true;
  const [u] = await db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(eq(t.usuarios.id, id), eq(t.usuarios.escritorioId, s.escritorioId)));
  return Boolean(u);
}

const ehGestorOuTodos = (s: Sessao, gestorId: number | null) => s.perm.processos >= 2 || gestorId === s.userId;

// ---------- iniciar ----------

export async function iniciar(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 2);
  const empresaId = Number(form.get("empresaId"));
  const modeloId = Number(form.get("modeloId")) || null;
  const nome = String(form.get("nome") ?? "").trim();
  const gestorId = Number(form.get("gestorId")) || s.userId;
  const inicio = String(form.get("inicio") ?? "");
  const previsao = String(form.get("previsao") ?? "");
  const erros: Record<string, string> = {};
  if (!empresaId) erros.empresaId = "Escolha a empresa";
  if (!modeloId && nome.length < 3) erros.nome = "Escolha um modelo ou dê um nome ao processo";
  if (!dataOk(inicio)) erros.inicio = "Informe a data de início";
  if (previsao && !dataOk(previsao)) erros.previsao = "Data inválida";
  if (dataOk(previsao) && dataOk(inicio) && previsao < inicio) erros.previsao = "A previsão não pode ser antes do início";
  if (Object.keys(erros).length) return { erros };
  const [emp] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!emp || !(await usuarioValido(s, gestorId))) return { msg: "Empresa ou gestor inválido." };
  const id = await iniciarProcesso({
    escritorioId: s.escritorioId,
    empresaId,
    modeloId,
    nome,
    gestorId,
    inicio,
    previsao: previsao || null,
    usuarioId: s.userId,
    observacoes: String(form.get("observacoes") ?? "").trim().slice(0, 2000),
  });
  atualizar();
  return { ok: true, id: id ?? undefined };
}

// ---------- passos ----------

async function passoComProcesso(s: Sessao, passoId: number) {
  const [r] = await db
    .select({ passo: t.processoPassos, processoId: t.processos.id })
    .from(t.processoPassos)
    .innerJoin(t.processos, eq(t.processos.id, t.processoPassos.processoId))
    .where(and(eq(t.processoPassos.id, passoId), eq(t.processos.escritorioId, s.escritorioId)));
  if (!r) return null;
  const proc = await obterProcesso(s, r.processoId);
  return proc ? { passo: r.passo, proc } : null;
}

async function avisarCliente(proc: NonNullable<Awaited<ReturnType<typeof obterProcesso>>>, passo: typeof t.processoPassos.$inferSelect, usuarioId: number, editado?: { enviar: boolean; texto: string }) {
  if (!passo.emailCliente) return "";
  if (editado && !editado.enviar) return " Aviso ao cliente não enviado (desmarcado).";
  if (!proc.emails.length) return " Aviso ao cliente não enviado: a empresa não tem contato com e-mail.";
  if (!smtpConfigurado()) return " Aviso ao cliente não enviado: e-mail não configurado.";
  const vars = { empresa: proc.empresa, processo: proc.nome, passo: passo.titulo };
  const texto =
    editado?.texto.trim() ||
    passo.textoEmail?.trim() ||
    'Olá,\n\nInformamos que a etapa "{passo}" do processo "{processo}" foi concluída.\n\nQualquer dúvida, é só responder este e-mail.';
  try {
    await enviarGuia({ escritorioId: (await db.select({ e: t.processos.escritorioId }).from(t.processos).where(eq(t.processos.id, proc.id)))[0]?.e, usuarioId, empresaId: proc.empresaId, para: proc.emails, assunto: aplicarModelo("{processo} – {passo} – {empresa}", vars), texto: aplicarModelo(texto, vars), anexos: [] });
    await db.insert(t.processoEventos).values({ processoId: proc.id, passoId: passo.id, usuarioId, acao: "email_enviado", detalhe: { para: proc.emails } });
    return " Cliente avisado por e-mail.";
  } catch (e) {
    const msg = String((e as Error).message).slice(0, 300);
    await db.insert(t.processoEventos).values({ processoId: proc.id, passoId: passo.id, usuarioId, acao: "email_falhou", detalhe: { erro: msg } });
    return ` O aviso ao cliente falhou: ${msg}`;
  }
}

export async function concluirPasso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  if (s.perm.processos < 1) return { msg: "Sem acesso a processos." };
  const r = await passoComProcesso(s, Number(form.get("passoId")));
  if (!r) return { msg: "Passo não encontrado." };
  const { passo, proc } = r;
  if (proc.status !== "em_andamento") return { msg: "O processo não está em andamento." };
  if (!ehGestorOuTodos(s, proc.gestorId) && passo.responsavelId !== s.userId) return { msg: "Só o responsável pelo passo ou o gestor podem concluí-lo." };
  if (passo.concluidoEm) return { msg: "Este passo já foi concluído." };
  if (passo.pedeAutorizacao && !passo.autorizadoEm) return { msg: "Este passo precisa da autorização do gestor antes de ser concluído." };

  // caminhos alternativos: passo condicionado só anda depois da decisão
  if (passo.condOrdem) {
    const [dec] = await db.select({ escolha: t.processoPassos.escolha, titulo: t.processoPassos.titulo }).from(t.processoPassos).where(and(eq(t.processoPassos.processoId, proc.id), eq(t.processoPassos.ordem, passo.condOrdem)));
    if (dec && !dec.escolha) return { msg: `Este passo depende da decisão "${dec.titulo}", que ainda não foi tomada.` };
  }
  const opcoes = (passo.opcoes ?? "").split("\n").map((o) => o.trim()).filter(Boolean);
  const escolha = String(form.get("escolha") ?? "").trim();
  if (opcoes.length && !opcoes.includes(escolha)) return { msg: "Escolha uma das respostas para concluir a decisão." };

  await db
    .update(t.processoPassos)
    .set({ concluidoEm: new Date(), concluidoPor: s.userId, ...(opcoes.length ? { escolha } : {}) })
    .where(and(eq(t.processoPassos.id, passo.id), sql`${t.processoPassos.concluidoEm} IS NULL`));
  await db.insert(t.processoEventos).values({ processoId: proc.id, passoId: passo.id, usuarioId: s.userId, acao: "passo_concluido", detalhe: { passo: passo.titulo } });
  let caminho = "";
  if (opcoes.length) {
    // pula os passos de outros caminhos e libera os do caminho escolhido
    const dependentes = await db.select().from(t.processoPassos).where(and(eq(t.processoPassos.processoId, proc.id), eq(t.processoPassos.condOrdem, passo.ordem)));
    let pulados = 0;
    for (const dpt of dependentes) {
      if (dpt.condOpcao === escolha) {
        if (dpt.pulado) await db.update(t.processoPassos).set({ pulado: false, concluidoEm: null, concluidoPor: null }).where(eq(t.processoPassos.id, dpt.id));
      } else if (!dpt.concluidoEm) {
        await db.update(t.processoPassos).set({ pulado: true, concluidoEm: new Date(), concluidoPor: null }).where(eq(t.processoPassos.id, dpt.id));
        pulados++;
      }
    }
    await db.insert(t.processoEventos).values({ processoId: proc.id, passoId: passo.id, usuarioId: s.userId, acao: "decisao", detalhe: { passo: passo.titulo, escolha, pulados } });
    caminho = ` Caminho "${escolha}"${pulados ? `: ${pulados} passo(s) de outros caminhos pulado(s)` : ""}.`;
  }
  const aviso = await avisarCliente(proc, passo, s.userId, form.has("emailTexto") ? { enviar: form.get("emailEnviar") === "on", texto: String(form.get("emailTexto") ?? "").slice(0, 5000) } : undefined);

  const [{ abertos }] = await db
    .select({ abertos: sql<number>`COUNT(*)` })
    .from(t.processoPassos)
    .where(and(eq(t.processoPassos.processoId, proc.id), sql`${t.processoPassos.concluidoEm} IS NULL`));
  let fim = "";
  if (Number(abertos) === 0) {
    await db.update(t.processos).set({ status: "concluido", concluidoEm: new Date() }).where(eq(t.processos.id, proc.id));
    await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "status", detalhe: { de: proc.status, para: "concluido", automatico: true } });
    fim = " Todos os passos concluídos: processo concluído.";
  }
  atualizar(proc.id);
  return { ok: true, msg: `Passo concluído.${caminho}${aviso}${fim}` };
}

export async function reabrirPasso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const r = await passoComProcesso(s, Number(form.get("passoId")));
  if (!r) return { msg: "Passo não encontrado." };
  if (!ehGestorOuTodos(s, r.proc.gestorId)) return { msg: "Só o gestor pode reabrir passos." };
  if (r.passo.pulado) return { msg: "Este passo foi pulado pela decisão. Reabra a decisão para mudar o caminho." };
  await db.update(t.processoPassos).set({ concluidoEm: null, concluidoPor: null, escolha: null }).where(eq(t.processoPassos.id, r.passo.id));
  if (r.passo.opcoes) {
    // reabrir a decisão desfaz os pulos que ela causou
    await db
      .update(t.processoPassos)
      .set({ pulado: false, concluidoEm: null, concluidoPor: null })
      .where(and(eq(t.processoPassos.processoId, r.proc.id), eq(t.processoPassos.condOrdem, r.passo.ordem), eq(t.processoPassos.pulado, true)));
  }
  if (r.proc.status === "concluido") await db.update(t.processos).set({ status: "em_andamento", concluidoEm: null }).where(eq(t.processos.id, r.proc.id));
  await db.insert(t.processoEventos).values({ processoId: r.proc.id, passoId: r.passo.id, usuarioId: s.userId, acao: "passo_reaberto", detalhe: { passo: r.passo.titulo } });
  atualizar(r.proc.id);
  return { ok: true, msg: "Passo reaberto." };
}

export async function autorizarPasso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const r = await passoComProcesso(s, Number(form.get("passoId")));
  if (!r) return { msg: "Passo não encontrado." };
  if (r.proc.gestorId !== s.userId && s.perm.processos < 3) return { msg: "Só o gestor do processo pode autorizar." };
  await db.update(t.processoPassos).set({ autorizadoEm: new Date(), autorizadoPor: s.userId }).where(eq(t.processoPassos.id, r.passo.id));
  await db.insert(t.processoEventos).values({ processoId: r.proc.id, passoId: r.passo.id, usuarioId: s.userId, acao: "passo_autorizado", detalhe: { passo: r.passo.titulo } });
  atualizar(r.proc.id);
  return { ok: true, msg: "Passo autorizado." };
}

export async function editarPasso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const r = await passoComProcesso(s, Number(form.get("passoId")));
  if (!r) return { msg: "Passo não encontrado." };
  if (!ehGestorOuTodos(s, r.proc.gestorId)) return { msg: "Só o gestor pode alterar o passo." };
  const responsavelId = Number(form.get("responsavelId")) || null;
  const prazo = String(form.get("prazo") ?? "");
  if (!(await usuarioValido(s, responsavelId))) return { msg: "Usuário inválido." };
  await db
    .update(t.processoPassos)
    .set({ responsavelId, prazo: dataOk(prazo) ? prazo : null })
    .where(eq(t.processoPassos.id, r.passo.id));
  await db.insert(t.processoEventos).values({ processoId: r.proc.id, passoId: r.passo.id, usuarioId: s.userId, acao: "passo_responsavel", detalhe: { passo: r.passo.titulo, prazo: dataOk(prazo) ? prazo : null } });
  atualizar(r.proc.id);
  return { ok: true, msg: "Passo atualizado." };
}

export async function incluirPasso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  if (!ehGestorOuTodos(s, proc.gestorId)) return { msg: "Só o gestor pode incluir passos." };
  const titulo = String(form.get("titulo") ?? "").trim().slice(0, 200);
  if (titulo.length < 2) return { erros: { titulo: "Descreva o passo" } };
  const responsavelId = Number(form.get("responsavelId")) || proc.gestorId;
  const prazo = String(form.get("prazo") ?? "");
  if (!(await usuarioValido(s, responsavelId))) return { msg: "Usuário inválido." };
  const [{ ultima }] = await db.select({ ultima: max(t.processoPassos.ordem) }).from(t.processoPassos).where(eq(t.processoPassos.processoId, proc.id));
  await db.insert(t.processoPassos).values({ processoId: proc.id, ordem: (ultima ?? 0) + 1, titulo, prazo: dataOk(prazo) ? prazo : null, responsavelId });
  if (proc.status === "concluido") await db.update(t.processos).set({ status: "em_andamento", concluidoEm: null }).where(eq(t.processos.id, proc.id));
  await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "passo_incluido", detalhe: { passo: titulo } });
  atualizar(proc.id);
  return { ok: true, msg: "Passo incluído." };
}

// ---------- processo ----------

export async function alterarStatus(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  if (!ehGestorOuTodos(s, proc.gestorId)) return { msg: "Só o gestor pode mudar o status." };
  const status = String(form.get("status")) as Status;
  if (!STATUS.includes(status)) return { msg: "Status inválido." };
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 500);
  if ((status === "suspenso" || status === "desistencia") && motivo.length < 3) return { erros: { motivo: "Informe o motivo" } };
  await db
    .update(t.processos)
    .set({ status, concluidoEm: status === "concluido" ? new Date() : null })
    .where(eq(t.processos.id, proc.id));
  await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "status", detalhe: { de: proc.status, para: status, motivo: motivo || null } });
  atualizar(proc.id);
  return { ok: true, msg: "Status alterado." };
}

export async function editarProcesso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  if (!ehGestorOuTodos(s, proc.gestorId)) return { msg: "Só o gestor pode alterar o processo." };
  const gestorId = Number(form.get("gestorId")) || null;
  const previsao = String(form.get("previsao") ?? "");
  const nome = String(form.get("nome") ?? "").trim().slice(0, 150);
  if (!(await usuarioValido(s, gestorId))) return { msg: "Gestor inválido." };
  if (!dataOk(previsao)) return { erros: { previsao: "Data inválida" } };
  if (nome.length < 2) return { erros: { nome: "Informe o nome" } };
  await db
    .update(t.processos)
    .set({ gestorId, previsao, nome, observacoes: String(form.get("observacoes") ?? "").trim().slice(0, 2000) || null })
    .where(eq(t.processos.id, proc.id));
  if (gestorId !== proc.gestorId)
    await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "gestor", detalhe: { de: proc.gestor, para: gestorId } });
  atualizar(proc.id);
  return { ok: true, msg: "Processo salvo." };
}

export async function comentarProcesso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  const texto = String(form.get("texto") ?? "").trim().slice(0, 2000);
  if (!texto) return { erros: { texto: "Escreva o comentário" } };
  await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "comentario", detalhe: { texto } });
  atualizar(proc.id);
  return { ok: true };
}

export async function anexarProcesso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { msg: "Escolha o arquivo." };
  const erro = await validarArquivo(arquivo);
  if (erro) return { msg: erro };
  const passoId = Number(form.get("passoId")) || null;
  const rel = await salvarArquivo(arquivo);
  await db.insert(t.processoAnexos).values({
    processoId: proc.id,
    passoId: passoId && proc.passos.some((p) => p.id === passoId) ? passoId : null,
    arquivoPath: rel,
    nomeOriginal: arquivo.name.slice(0, 255),
    mime: arquivo.type,
    tamanhoBytes: arquivo.size,
    enviadoPor: s.userId,
  });
  await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "anexo_incluido", detalhe: { arquivo: arquivo.name } });
  atualizar(proc.id);
  return { ok: true, msg: "Arquivo anexado." };
}

export async function excluirAnexoProcesso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const [a] = await db
    .select({ id: t.processoAnexos.id, caminho: t.processoAnexos.arquivoPath, nome: t.processoAnexos.nomeOriginal, processoId: t.processoAnexos.processoId })
    .from(t.processoAnexos)
    .innerJoin(t.processos, eq(t.processos.id, t.processoAnexos.processoId))
    .where(and(eq(t.processoAnexos.id, Number(form.get("id"))), eq(t.processos.escritorioId, s.escritorioId)));
  if (!a) return { msg: "Arquivo não encontrado." };
  const proc = await obterProcesso(s, a.processoId);
  if (!proc || !ehGestorOuTodos(s, proc.gestorId)) return { msg: "Só o gestor pode excluir arquivos." };
  await db.delete(t.processoAnexos).where(eq(t.processoAnexos.id, a.id));
  await removerArquivo(a.caminho);
  await db.insert(t.processoEventos).values({ processoId: a.processoId, usuarioId: s.userId, acao: "anexo_excluido", detalhe: { arquivo: a.nome } });
  atualizar(a.processoId);
  return { ok: true, msg: "Arquivo excluído." };
}

// ---------- lote (lista) ----------

export async function loteProcessos(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 2);
  const ids = [...new Set(form.getAll("ids").map(Number).filter((n) => n > 0))].slice(0, 500);
  const acao = String(form.get("acao") ?? "");
  if (!ids.length) return { msg: "Nenhum processo selecionado." };
  const alvo = (
    await db.select({ id: t.processos.id, status: t.processos.status }).from(t.processos).where(and(inArray(t.processos.id, ids), eq(t.processos.escritorioId, s.escritorioId)))
  );
  if (!alvo.length) return { msg: "Nenhum processo encontrado." };
  const alvoIds = alvo.map((a) => a.id);

  if (acao === "excluir") {
    if (s.perm.processos < 3) return { msg: "Você não tem permissão para excluir processos." };
    const anexos = await db.select({ caminho: t.processoAnexos.arquivoPath }).from(t.processoAnexos).where(inArray(t.processoAnexos.processoId, alvoIds));
    await db.delete(t.processos).where(inArray(t.processos.id, alvoIds));
    for (const a of anexos) await removerArquivo(a.caminho);
    atualizar();
    return { ok: true, msg: `${alvoIds.length} processo(s) excluído(s).` };
  }
  if (acao === "gestor") {
    const gestorId = Number(form.get("gestorId")) || null;
    if (!(await usuarioValido(s, gestorId))) return { msg: "Gestor inválido." };
    await db.update(t.processos).set({ gestorId }).where(inArray(t.processos.id, alvoIds));
    await db.insert(t.processoEventos).values(alvoIds.map((id) => ({ processoId: id, usuarioId: s.userId, acao: "gestor" as const, detalhe: { para: gestorId, lote: true } })));
    atualizar();
    return { ok: true, msg: `Gestor transferido em ${alvoIds.length} processo(s).` };
  }
  if (STATUS.includes(acao as Status)) {
    const status = acao as Status;
    await db.update(t.processos).set({ status, concluidoEm: status === "concluido" ? new Date() : null }).where(inArray(t.processos.id, alvoIds));
    await db.insert(t.processoEventos).values(alvo.map((a) => ({ processoId: a.id, usuarioId: s.userId, acao: "status" as const, detalhe: { de: a.status, para: status, lote: true } })));
    atualizar();
    return { ok: true, msg: `Status alterado em ${alvoIds.length} processo(s).` };
  }
  return { msg: "Escolha o que fazer." };
}

// ---------- recorrentes ----------

export async function gerarRecorrentesAgora(): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const r = await gerarRecorrentes(s.escritorioId, hojeIso());
  atualizar();
  revalidatePath("/processos/recorrentes");
  return { ok: true, msg: `${r.criados} processo(s) recorrente(s) iniciado(s).` };
}

// ---------- e-mail avulso ao cliente ----------

export async function emailAoCliente(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 1);
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  if (!ehGestorOuTodos(s, proc.gestorId)) return { msg: "Só o gestor pode enviar comunicados deste processo." };
  const assunto = String(form.get("assunto") ?? "").trim().slice(0, 200);
  const texto = String(form.get("texto") ?? "").trim().slice(0, 10000);
  if (assunto.length < 3 || texto.length < 5) return { msg: "Preencha o assunto e o texto." };
  if (!proc.emails.length) return { msg: "A empresa não tem contato com e-mail." };
  try {
    await enviarGuia({ escritorioId: s.escritorioId, usuarioId: s.userId, empresaId: proc.empresaId, para: proc.emails, assunto, texto, anexos: [] });
  } catch (e) {
    return { msg: `Falhou: ${(e as Error).message}` };
  }
  await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "email_cliente", detalhe: { assunto, para: proc.emails } });
  atualizar(proc.id);
  return { ok: true, msg: `Enviado para ${proc.emails.join(", ")}.` };
}

// ---------- documentos pedidos ao cliente ----------

export async function pedirDocumentos(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 1);
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  if (!ehGestorOuTodos(s, proc.gestorId)) return { msg: "Só o gestor pode pedir documentos." };
  const nomes = String(form.get("itens") ?? "").split("\n").map((x) => x.trim().slice(0, 200)).filter(Boolean).slice(0, 30);
  if (!nomes.length) return { msg: "Liste os documentos, um por linha." };
  await db.insert(t.processoDocs).values(nomes.map((nome) => ({ processoId: proc.id, nome })));
  // link de envio sem login (60 dias), reaproveitado enquanto valer
  let token = proc.docsToken && proc.docsExpiraEm && proc.docsExpiraEm > new Date() ? proc.docsToken : null;
  if (!token) {
    const { randomBytes } = await import("node:crypto");
    token = randomBytes(24).toString("hex");
    await db.update(t.processos).set({ docsToken: token, docsExpiraEm: new Date(Date.now() + 60 * 86_400_000) }).where(eq(t.processos.id, proc.id));
  }
  await db.insert(t.processoEventos).values({ processoId: proc.id, usuarioId: s.userId, acao: "docs_pedidos", detalhe: { itens: nomes } });
  const link = `${process.env.APP_URL ?? ""}/envio-processo/${token}`;
  let aviso = "";
  if (form.get("avisar") === "on" && proc.emails.length) {
    try {
      await enviarGuia({
        escritorioId: s.escritorioId, usuarioId: s.userId, empresaId: proc.empresaId, para: proc.emails,
        assunto: `Documentos para o processo ${proc.nome} – ${proc.empresa}`,
        texto: `Olá,\n\nPara andamento do processo "${proc.nome}", precisamos destes documentos:\n\n${nomes.map((n) => `• ${n}`).join("\n")}\n\nEnvie pelo link (não precisa de senha):\n${link}\n\nObrigado!`,
        anexos: [],
      });
      aviso = " Cliente avisado por e-mail.";
    } catch (e) {
      aviso = ` O e-mail falhou: ${(e as Error).message}`;
    }
  }
  atualizar(proc.id);
  return { ok: true, msg: `${nomes.length} documento(s) pedido(s). Link de envio: ${link}${aviso}` };
}

export async function situacaoDocumento(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 1);
  const id = Number(form.get("docId"));
  const st = String(form.get("status"));
  if (!["pendente", "recebido", "dispensado"].includes(st)) return { msg: "Situação inválida." };
  const [d] = await db.select({ processoId: t.processoDocs.processoId }).from(t.processoDocs).innerJoin(t.processos, eq(t.processos.id, t.processoDocs.processoId)).where(and(eq(t.processoDocs.id, id), eq(t.processos.escritorioId, s.escritorioId)));
  if (!d) return { msg: "Documento não encontrado." };
  await db.update(t.processoDocs).set({ status: st as "pendente", recebidoEm: st === "recebido" ? new Date() : null }).where(eq(t.processoDocs.id, id));
  atualizar(d.processoId);
  return { ok: true };
}

export async function alternarPortalProcesso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 2);
  const proc = await obterProcesso(s, Number(form.get("processoId")));
  if (!proc) return { msg: "Processo não encontrado." };
  await db.update(t.processos).set({ visivelPortal: !proc.visivelPortal }).where(eq(t.processos.id, proc.id));
  atualizar(proc.id);
  return { ok: true, msg: proc.visivelPortal ? "O cliente não vê mais este processo no portal." : "O cliente passa a acompanhar este processo no portal." };
}
