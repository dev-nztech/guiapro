"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao, exigirSessao, type Sessao } from "@/data/sessao";
import { obterSolicitacao, rotuloStatusSol, STATUS_SOLICITACAO, type StatusSolicitacao } from "@/data/solicitacoes";
import { arquivosDoForm, avisarClienteSolicitacao, registrarMensagem, responsavelPadrao, tocarSolicitacao } from "@/lib/solicitacoes-servico";
import { iniciarProcesso } from "@/lib/processos-servico";
import { hojeIso } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string>; id?: number } | null;

const dataOk = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

function atualizar(id?: number) {
  revalidatePath("/solicitacoes");
  if (id) revalidatePath(`/solicitacoes/${id}`);
}

async function pertence(s: Sessao, tabela: "usuarios" | "departamentos" | "empresas", id: number | null) {
  if (!id) return true;
  const tb = t[tabela];
  const [r] = await db.select({ id: tb.id }).from(tb).where(and(eq(tb.id, id), eq(tb.escritorioId, s.escritorioId)));
  return Boolean(r);
}

export async function criarSolicitacao(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.solicitacoes >= 1);
  const empresaId = Number(form.get("empresaId")) || null;
  const departamentoId = Number(form.get("departamentoId")) || null;
  let responsavelId = Number(form.get("responsavelId")) || null;
  const assunto = String(form.get("assunto") ?? "").trim().slice(0, 200);
  const texto = String(form.get("texto") ?? "").trim().slice(0, 10000);
  const prazo = String(form.get("prazo") ?? "");
  const comCliente = form.get("comCliente") === "on";
  const erros: Record<string, string> = {};
  if (assunto.length < 3) erros.assunto = "Informe o assunto";
  if (texto.length < 2) erros.texto = "Escreva a mensagem";
  if (comCliente && !empresaId) erros.empresaId = "Para conversar com o cliente, escolha a empresa";
  if (prazo && !dataOk(prazo)) erros.prazo = "Data inválida";
  if (Object.keys(erros).length) return { erros };
  if (!(await pertence(s, "empresas", empresaId)) || !(await pertence(s, "departamentos", departamentoId)) || !(await pertence(s, "usuarios", responsavelId)))
    return { msg: "Dados inválidos." };
  const { arquivos, erro } = await arquivosDoForm(form);
  if (erro) return { msg: erro };
  responsavelId ??= (await responsavelPadrao(empresaId, departamentoId)) ?? s.userId;

  const [res] = await db.insert(t.solicitacoes).values({
    escritorioId: s.escritorioId,
    empresaId,
    departamentoId,
    responsavelId,
    assunto,
    origem: comCliente ? "cliente" : "interna",
    status: comCliente ? "aguardando_cliente" : "aberta",
    prazo: prazo || null,
    abertaPorUsuario: s.userId,
    naoLidaCliente: comCliente,
  });
  const id = (res as unknown as { insertId: number }).insertId;
  await registrarMensagem({ solicitacaoId: id, usuarioId: s.userId, tipo: "mensagem", texto, arquivos });
  const aviso = comCliente && form.get("avisar") === "on" ? await avisarClienteSolicitacao(id, texto) : "";
  atualizar();
  return { ok: true, id, msg: `Solicitação criada.${aviso}` };
}

export async function responder(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const sol = await obterSolicitacao(s, Number(form.get("id")));
  if (!sol) return { msg: "Solicitação não encontrada." };
  const texto = String(form.get("texto") ?? "").trim().slice(0, 10000);
  const interna = form.get("interna") === "on" || sol.origem === "interna";
  if (texto.length < 1) return { erros: { texto: "Escreva a resposta" } };
  const { arquivos, erro } = await arquivosDoForm(form);
  if (erro) return { msg: erro };
  await registrarMensagem({ solicitacaoId: sol.id, usuarioId: s.userId, tipo: sol.origem === "interna" ? "mensagem" : interna ? "nota_interna" : "mensagem", texto, arquivos });

  const novo = String(form.get("novoStatus") ?? "") as StatusSolicitacao | "";
  const campos: Partial<typeof t.solicitacoes.$inferInsert> = { naoLidaEscritorio: false };
  if (!interna) campos.naoLidaCliente = true;
  if (novo && STATUS_SOLICITACAO.includes(novo) && novo !== sol.status) {
    campos.status = novo;
    campos.finalizadaEm = novo === "finalizada" ? new Date() : null;
  } else if (sol.status === "aberta") campos.status = "em_andamento";
  await tocarSolicitacao(sol.id, campos);
  if (campos.status && campos.status !== sol.status)
    await registrarMensagem({ solicitacaoId: sol.id, usuarioId: s.userId, tipo: "evento", texto: `Status: ${rotuloStatusSol[sol.status]} → ${rotuloStatusSol[campos.status as StatusSolicitacao]}` });
  const aviso = !interna && sol.origem === "cliente" && form.get("avisar") === "on" ? await avisarClienteSolicitacao(sol.id, texto) : "";
  atualizar(sol.id);
  return { ok: true, msg: `${interna && sol.origem === "cliente" ? "Nota interna registrada" : "Resposta enviada"}.${aviso}` };
}

export async function atualizarSolicitacao(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const sol = await obterSolicitacao(s, Number(form.get("id")));
  if (!sol) return { msg: "Solicitação não encontrada." };
  const responsavelId = Number(form.get("responsavelId")) || null;
  const departamentoId = Number(form.get("departamentoId")) || null;
  const prazo = String(form.get("prazo") ?? "");
  const status = String(form.get("status")) as StatusSolicitacao;
  if (!STATUS_SOLICITACAO.includes(status)) return { msg: "Status inválido." };
  if (prazo && !dataOk(prazo)) return { erros: { prazo: "Data inválida" } };
  if (!(await pertence(s, "usuarios", responsavelId)) || !(await pertence(s, "departamentos", departamentoId))) return { msg: "Dados inválidos." };

  const mudancas: string[] = [];
  if (responsavelId !== sol.responsavelId) mudancas.push("responsável alterado");
  if (departamentoId !== sol.departamentoId) mudancas.push("departamento alterado");
  if ((prazo || null) !== sol.prazo) mudancas.push(prazo ? `prazo ${prazo.split("-").reverse().join("/")}` : "prazo removido");
  if (status !== sol.status) mudancas.push(`status: ${rotuloStatusSol[sol.status]} → ${rotuloStatusSol[status]}`);
  if (!mudancas.length) return { ok: true, msg: "Nada mudou." };
  await tocarSolicitacao(sol.id, { responsavelId, departamentoId, prazo: prazo || null, status, finalizadaEm: status === "finalizada" ? (sol.finalizadaEm ?? new Date()) : null });
  await registrarMensagem({ solicitacaoId: sol.id, usuarioId: s.userId, tipo: "evento", texto: mudancas.join(" · ") });
  atualizar(sol.id);
  return { ok: true, msg: "Solicitação atualizada." };
}

export async function iniciarProcessoDaSolicitacao(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 2);
  const sol = await obterSolicitacao(s, Number(form.get("id")));
  if (!sol) return { msg: "Solicitação não encontrada." };
  if (!sol.empresaId) return { msg: "A solicitação não tem empresa." };
  if (sol.processoId) return { msg: "Já existe um processo ligado a esta solicitação." };
  const modeloId = Number(form.get("modeloId")) || null;
  const processoId = await iniciarProcesso({
    escritorioId: s.escritorioId,
    empresaId: sol.empresaId,
    modeloId,
    nome: modeloId ? null : sol.assunto,
    gestorId: sol.responsavelId ?? s.userId,
    inicio: hojeIso(),
    usuarioId: s.userId,
    observacoes: `Aberto a partir da solicitação #${sol.id}: ${sol.assunto}`,
  });
  if (!processoId) return { msg: "Não foi possível iniciar o processo." };
  await tocarSolicitacao(sol.id, { processoId, status: sol.status === "aberta" ? "em_andamento" : sol.status });
  await registrarMensagem({ solicitacaoId: sol.id, usuarioId: s.userId, tipo: "evento", texto: `Processo #${processoId} iniciado a partir desta solicitação` });
  atualizar(sol.id);
  revalidatePath("/processos");
  return { ok: true, msg: "Processo iniciado.", id: processoId };
}

export async function loteSolicitacoes(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.solicitacoes >= 2);
  const ids = [...new Set(form.getAll("ids").map(Number).filter((n) => n > 0))].slice(0, 500);
  const acao = String(form.get("acao") ?? "");
  if (!ids.length) return { msg: "Nada selecionado." };
  const alvo = (await db.select({ id: t.solicitacoes.id }).from(t.solicitacoes).where(and(inArray(t.solicitacoes.id, ids), eq(t.solicitacoes.escritorioId, s.escritorioId)))).map((r) => r.id);
  if (!alvo.length) return { msg: "Nada encontrado." };
  if (acao === "finalizar") {
    await db.update(t.solicitacoes).set({ status: "finalizada", finalizadaEm: new Date(), naoLidaEscritorio: false }).where(inArray(t.solicitacoes.id, alvo));
    for (const id of alvo) await registrarMensagem({ solicitacaoId: id, usuarioId: s.userId, tipo: "evento", texto: "Finalizada (em lote)" });
  } else if (acao === "responsavel") {
    const responsavelId = Number(form.get("responsavelId")) || null;
    if (!(await pertence(s, "usuarios", responsavelId))) return { msg: "Usuário inválido." };
    await db.update(t.solicitacoes).set({ responsavelId }).where(inArray(t.solicitacoes.id, alvo));
    for (const id of alvo) await registrarMensagem({ solicitacaoId: id, usuarioId: s.userId, tipo: "evento", texto: "Responsável alterado (em lote)" });
  } else if (acao === "lidas") {
    await db.update(t.solicitacoes).set({ naoLidaEscritorio: false }).where(inArray(t.solicitacoes.id, alvo));
  } else return { msg: "Escolha o que fazer." };
  atualizar();
  return { ok: true, msg: `${alvo.length} solicitação(ões) atualizada(s).` };
}

// ---------- respostas padrão ----------

export async function salvarRespostaPadrao(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.solicitacoes >= 2);
  const id = Number(form.get("id")) || null;
  const titulo = String(form.get("titulo") ?? "").trim().slice(0, 120);
  const texto = String(form.get("texto") ?? "").trim().slice(0, 5000);
  if (form.get("excluir") === "1" && id) {
    await db.delete(t.respostasPadrao).where(and(eq(t.respostasPadrao.id, id), eq(t.respostasPadrao.escritorioId, s.escritorioId)));
    revalidatePath("/solicitacoes/respostas");
    return { ok: true, msg: "Excluída." };
  }
  if (titulo.length < 2 || texto.length < 2) return { msg: "Preencha título e texto." };
  try {
    if (id) await db.update(t.respostasPadrao).set({ titulo, texto }).where(and(eq(t.respostasPadrao.id, id), eq(t.respostasPadrao.escritorioId, s.escritorioId)));
    else await db.insert(t.respostasPadrao).values({ escritorioId: s.escritorioId, titulo, texto });
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { msg: "Já existe uma resposta com esse título." };
    throw e;
  }
  revalidatePath("/solicitacoes/respostas");
  return { ok: true, msg: "Salva." };
}

export async function alternarSilencio(_p: { ok?: boolean; msg?: string } | null, form: FormData): Promise<{ ok?: boolean; msg?: string } | null> {
  const s = await exigirPermissao((p) => p.solicitacoes >= 1);
  const id = Number(form.get("id"));
  const [sol] = await db.select({ id: t.solicitacoes.id }).from(t.solicitacoes).where(and(eq(t.solicitacoes.id, id), eq(t.solicitacoes.escritorioId, s.escritorioId)));
  if (!sol) return { msg: "Solicitação não encontrada." };
  const r = await db.delete(t.solicitacaoSilenciadas).where(and(eq(t.solicitacaoSilenciadas.solicitacaoId, id), eq(t.solicitacaoSilenciadas.usuarioId, s.userId)));
  const removeu = (r as unknown as [{ affectedRows: number }])[0].affectedRows > 0;
  if (!removeu) await db.insert(t.solicitacaoSilenciadas).values({ solicitacaoId: id, usuarioId: s.userId });
  revalidatePath("/solicitacoes");
  revalidatePath(`/solicitacoes/${id}`);
  return { ok: true, msg: removeu ? "Notificações reativadas." : "Silenciada: respostas novas não contam no seu menu." };
}
