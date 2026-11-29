"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao, exigirSessao } from "@/data/sessao";
import { estaAberta, obterDemandaDetalhe, statusAberto } from "@/data/demandas";
import { caminhoAbsoluto, removerArquivo, salvarArquivo, validarArquivo } from "@/lib/arquivos";
import { enviarGuia } from "@/lib/email";
import { competencia, dataCurta } from "@/lib/formato";
import { montarEmail } from "@/lib/modelos-email";
import { enviarAnexoWhatsapp, whatsappAposEnvioImediato } from "@/lib/whatsapp";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string> } | null;

const afetadas = (r: unknown) => (r as [{ affectedRows: number }])[0].affectedRows;
const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");

function atualizar(id: number) {
  revalidatePath("/entregas");
  revalidatePath(`/entregas/${id}`);
}

// ---------- baixa com protocolo / anexo / e-mail ----------

const baixaSchema = z.object({
  id: z.coerce.number().int().positive(),
  protocolo: z.string().trim().max(120).optional(),
  envio: z.enum(["nao", "imediato", "agendado", "pre_agendado"]),
  vencimento: z.union([dataIso, z.literal("")]).optional(),
  comentarioCliente: z.string().trim().max(2000).optional(),
  comentarioInterno: z.string().trim().max(2000).optional(),
});

export async function registrarBaixa(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const parsed = baixaSchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { erros: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const v = parsed.data;

  const d = await obterDemandaDetalhe(s, v.id);
  if (!d) return { msg: "Demanda não encontrada." };
  if (!estaAberta(d.status)) return { msg: "Esta demanda não está mais pendente. Atualize a página." };
  if (d.exigirRobo) return { msg: "Esta obrigação só pode ser baixada por automação." };

  const arquivo = form.get("arquivo");
  const temArquivo = arquivo instanceof File && arquivo.size > 0;
  if (temArquivo) {
    const erro = await validarArquivo(arquivo);
    if (erro) return { erros: { arquivo: erro } };
  }
  if (v.envio !== "nao" && !temArquivo) return { erros: { envio: "Para enviar por e-mail, anexe a guia." } };
  if (v.envio !== "nao" && d.destinatarios.length === 0)
    return { erros: { envio: "A empresa não tem contato com e-mail marcado para receber guias." } };

  const [cfg] = await db.select().from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1);
  const protocolo = v.protocolo || null;
  const entregar = Boolean(protocolo) || (cfg?.protocoloVazio ?? "considerar_entregue") === "considerar_entregue";

  // 1) arquivo no disco + registro
  let anexoId: number | null = null;
  let anexoRel: string | null = null;
  if (temArquivo) {
    anexoRel = await salvarArquivo(arquivo);
    const [res] = await db.insert(t.demandaAnexos).values({
      demandaId: d.id,
      arquivoPath: anexoRel,
      nomeOriginal: arquivo.name.slice(0, 255),
      mime: arquivo.type,
      tamanhoBytes: arquivo.size,
      vencimento: v.vencimento || null,
      envio: v.envio,
      envioStatus: v.envio === "nao" ? "nao_enviar" : "na_fila",
      comentarioCliente: v.comentarioCliente || null,
      enviadoPor: s.userId,
    });
    anexoId = (res as unknown as { insertId: number }).insertId;
    await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "anexo_incluido", detalhe: { arquivo: arquivo.name } });
  }

  // 2) baixa
  if (entregar) {
    const r = await db
      .update(t.demandas)
      .set({
        status: "entregue",
        protocolo: protocolo ?? "OK",
        entregueEm: new Date(),
        entreguePor: s.userId,
        comentarioInterno: v.comentarioInterno || d.comentarioInterno,
        ...(cfg?.responsavelAoOk === "quem_baixou" ? { responsavelId: s.userId } : {}),
      })
      .where(and(eq(t.demandas.id, d.id), statusAberto()));
    if (afetadas(r) === 0) return { msg: "Outra pessoa alterou esta demanda ao mesmo tempo. Atualize a página." };
    await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "entregue", detalhe: { protocolo: protocolo ?? "OK" } });
  } else if (v.comentarioInterno) {
    await db.update(t.demandas).set({ comentarioInterno: v.comentarioInterno }).where(eq(t.demandas.id, d.id));
  }

  // 3) e-mail
  let aviso = "";
  if (anexoId && anexoRel && v.envio === "imediato") {
    try {
      const email = await montarEmail(s.escritorioId, "guia", {
        empresa: d.empresa,
        obrigacao: d.obrigacao,
        competencia: competencia(d.competencia, d.competenciaRef),
        vencimento: v.vencimento ? dataCurta(v.vencimento) : "",
        comentario: v.comentarioCliente,
        departamento: d.departamento,
      });
      await enviarGuia({
        escritorioId: s.escritorioId,
        usuarioId: s.userId,
        empresaId: d.empresaId,
        para: d.destinatarios.map((c) => c.email!),
        assunto: email.assunto,
        texto: email.texto,
        anexos: [{ nome: arquivo instanceof File ? arquivo.name : "guia", caminho: caminhoAbsoluto(anexoRel), mime: arquivo instanceof File ? arquivo.type : "application/pdf" }],
        anexoIds: [anexoId],
      });
      await db.update(t.demandaAnexos).set({ envioStatus: "enviado", enviadoEm: new Date(), envioTentativas: 1 }).where(eq(t.demandaAnexos.id, anexoId));
      await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "anexo_enviado", detalhe: { para: d.destinatarios.map((c) => c.email) } });
      await whatsappAposEnvioImediato(s.escritorioId, d.id, [anexoId], s.userId);
    } catch (e) {
      const msg = String((e as Error).message).slice(0, 500);
      // volta para a fila: o cron (enviar-fila) tenta de novo sozinho
      await db.update(t.demandaAnexos).set({ envioStatus: "na_fila", envioErro: msg, envioTentativas: 1 }).where(eq(t.demandaAnexos.id, anexoId));
      await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "envio_falhou", detalhe: { erro: msg, novaTentativa: true } });
      aviso = ` A guia foi anexada, mas o e-mail falhou (${msg}). Ela ficou na fila e será reenviada automaticamente.`;
    }
  }

  if (anexoId && v.envio === "agendado") aviso = " Guia na fila: sai no horário de envio do departamento.";
  if (anexoId && v.envio === "pre_agendado") aviso = " Guia na fila: sai junto com o próximo envio agendado desta empresa e departamento.";

  atualizar(d.id);
  return {
    ok: !aviso || v.envio === "agendado" || v.envio === "pre_agendado",
    msg: (entregar ? "Baixa registrada." : "Anexo salvo. A demanda continua pendente até informar o protocolo.") + aviso,
  };
}

// ---------- dispensa ----------

export async function dispensar(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const id = Number(form.get("id"));
  const justificativa = String(form.get("justificativa") ?? "").trim().slice(0, 2000);
  if (s.podeDispensar === "nao") return { msg: "Você não tem permissão para dispensar demandas." };
  if (s.podeDispensar === "sim_justificativa" && justificativa.length < 5)
    return { erros: { justificativa: "Informe a justificativa (mín. 5 caracteres)." } };

  const d = await obterDemandaDetalhe(s, id);
  if (!d) return { msg: "Demanda não encontrada." };
  const r = await db
    .update(t.demandas)
    .set({ status: "dispensada", dispensadaEm: new Date(), dispensadaPor: s.userId, justificativa: justificativa || d.justificativa || null })
    .where(and(eq(t.demandas.id, id), statusAberto()));
  if (afetadas(r) === 0) return { msg: "Esta demanda não está mais pendente. Atualize a página." };
  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "dispensada", detalhe: justificativa ? { justificativa } : null });
  atualizar(id);
  return { ok: true, msg: "Demanda dispensada." };
}

// ---------- voltar para pendente ----------

export async function voltarParaPendente(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.alterarPrazos);
  const id = Number(form.get("id"));
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 500);
  if (motivo.length < 5) return { erros: { motivo: "Informe o motivo (mín. 5 caracteres)." } };
  const d = await obterDemandaDetalhe(s, id);
  if (!d) return { msg: "Demanda não encontrada." };
  if (d.status === "pendente") return { msg: "A demanda já está pendente." };
  if (d.status === "justificada") return { msg: "A demanda ainda está em aberto (atraso justificado)." };
  await db
    .update(t.demandas)
    .set({ status: "pendente", protocolo: null, entregueEm: null, entreguePor: null, dispensadaEm: null, dispensadaPor: null })
    .where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, s.escritorioId)));
  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "voltou_pendente", detalhe: { de: d.status, motivo } });
  atualizar(id);
  return { ok: true, msg: "A demanda voltou para pendente." };
}

// ---------- alterar prazo ----------

export async function alterarPrazo(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.alterarPrazos);
  const id = Number(form.get("id"));
  const p = z.object({ prazoTecnico: dataIso, prazoLegal: dataIso }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (p.data.prazoTecnico > p.data.prazoLegal) return { erros: { prazoTecnico: "O prazo técnico não pode passar do prazo legal." } };
  const d = await obterDemandaDetalhe(s, id);
  if (!d) return { msg: "Demanda não encontrada." };
  await db
    .update(t.demandas)
    .set({ prazoTecnico: p.data.prazoTecnico, prazoLegal: p.data.prazoLegal, prazoAlterado: true })
    .where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, s.escritorioId)));
  await db.insert(t.demandaEventos).values({
    demandaId: id,
    usuarioId: s.userId,
    acao: "prazo_alterado",
    detalhe: { antes: { tecnico: d.prazoTecnico, legal: d.prazoLegal }, depois: { tecnico: p.data.prazoTecnico, legal: p.data.prazoLegal } },
  });
  atualizar(id);
  return { ok: true, msg: "Prazos atualizados." };
}

// ---------- comentário no histórico ----------

export async function comentar(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const id = Number(form.get("id"));
  const texto = String(form.get("texto") ?? "").trim().slice(0, 2000);
  if (!texto) return { erros: { texto: "Escreva o comentário." } };
  const d = await obterDemandaDetalhe(s, id);
  if (!d) return { msg: "Demanda não encontrada." };
  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "comentario", detalhe: { texto } });
  atualizar(id);
  return { ok: true };
}

// ---------- enviar / reenviar um arquivo já anexado ----------

export async function enviarAnexo(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const anexoId = Number(form.get("anexoId"));
  const [a] = await db
    .select({ id: t.demandaAnexos.id, demandaId: t.demandaAnexos.demandaId, caminho: t.demandaAnexos.arquivoPath, nome: t.demandaAnexos.nomeOriginal, mime: t.demandaAnexos.mime, vencimento: t.demandaAnexos.vencimento, comentario: t.demandaAnexos.comentarioCliente, tentativas: t.demandaAnexos.envioTentativas })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .where(and(eq(t.demandaAnexos.id, anexoId), eq(t.demandas.escritorioId, s.escritorioId)))
    .limit(1);
  if (!a) return { msg: "Arquivo não encontrado." };
  const d = await obterDemandaDetalhe(s, a.demandaId);
  if (!d) return { msg: "Demanda não encontrada." };
  if (!d.destinatarios.length) return { msg: "A empresa não tem contato com e-mail marcado para receber guias." };

  try {
    const email = await montarEmail(s.escritorioId, "guia", {
      empresa: d.empresa,
      obrigacao: d.obrigacao,
      competencia: competencia(d.competencia, d.competenciaRef),
      vencimento: a.vencimento ? dataCurta(a.vencimento) : "",
      comentario: a.comentario,
      departamento: d.departamento,
    });
    await enviarGuia({
      escritorioId: s.escritorioId,
      usuarioId: s.userId,
      empresaId: d.empresaId,
      para: d.destinatarios.map((c) => c.email!),
      assunto: email.assunto,
      texto: email.texto,
      anexos: [{ nome: a.nome, caminho: caminhoAbsoluto(a.caminho), mime: a.mime }],
      anexoIds: [a.id],
    });
    await db
      .update(t.demandaAnexos)
      .set({ envio: "imediato", envioStatus: "enviado", enviadoEm: new Date(), envioErro: null, envioTentativas: a.tentativas + 1, enviadoPor: s.userId })
      .where(eq(t.demandaAnexos.id, a.id));
    await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "anexo_enviado", detalhe: { para: d.destinatarios.map((c) => c.email), arquivo: a.nome } });
    await whatsappAposEnvioImediato(s.escritorioId, d.id, [a.id], s.userId);
    atualizar(d.id);
    return { ok: true, msg: "Enviado." };
  } catch (e) {
    const msg = String((e as Error).message).slice(0, 500);
    await db.update(t.demandaAnexos).set({ envioStatus: "falhou", envioErro: msg, envioTentativas: a.tentativas + 1 }).where(eq(t.demandaAnexos.id, a.id));
    await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "envio_falhou", detalhe: { erro: msg } });
    atualizar(d.id);
    return { msg: `Falha no envio: ${msg}` };
  }
}

// ---------- justificar atraso ----------

export async function justificarAtraso(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const id = Number(form.get("id"));
  const justificativa = String(form.get("justificativa") ?? "").trim().slice(0, 2000);
  if (justificativa.length < 5) return { erros: { justificativa: "Explique o motivo do atraso (mín. 5 caracteres)." } };
  const d = await obterDemandaDetalhe(s, id);
  if (!d) return { msg: "Demanda não encontrada." };
  const r = await db
    .update(t.demandas)
    .set({ status: "justificada", justificativa })
    .where(and(eq(t.demandas.id, id), statusAberto()));
  if (afetadas(r) === 0) return { msg: "Esta demanda não está mais em aberto. Atualize a página." };
  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "justificada", detalhe: { justificativa } });
  atualizar(id);
  return { ok: true, msg: "Atraso justificado. A demanda continua em aberto até a baixa." };
}

// ---------- trocar responsável ----------

export async function alterarResponsavel(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.alterarPrazos);
  const id = Number(form.get("id"));
  const novo = Number(form.get("responsavelId")) || null;
  const d = await obterDemandaDetalhe(s, id);
  if (!d) return { msg: "Demanda não encontrada." };
  if (novo) {
    const [u] = await db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(eq(t.usuarios.id, novo), eq(t.usuarios.escritorioId, s.escritorioId)));
    if (!u) return { msg: "Usuário inválido." };
  }
  await db.update(t.demandas).set({ responsavelId: novo }).where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, s.escritorioId)));
  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "responsavel_alterado", detalhe: { de: d.responsavel, para: novo } });
  atualizar(id);
  return { ok: true, msg: "Responsável alterado." };
}

// ---------- anexos: cancelar envio agendado / excluir ----------

async function anexoDoEscritorio(escritorioId: number, anexoId: number) {
  const [a] = await db
    .select({ id: t.demandaAnexos.id, demandaId: t.demandaAnexos.demandaId, caminho: t.demandaAnexos.arquivoPath, nome: t.demandaAnexos.nomeOriginal, envioStatus: t.demandaAnexos.envioStatus })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .where(and(eq(t.demandaAnexos.id, anexoId), eq(t.demandas.escritorioId, escritorioId)))
    .limit(1);
  return a;
}

export async function cancelarEnvio(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const a = await anexoDoEscritorio(s.escritorioId, Number(form.get("anexoId")));
  if (!a || !(await obterDemandaDetalhe(s, a.demandaId))) return { msg: "Arquivo não encontrado." };
  const r = await db
    .update(t.demandaAnexos)
    .set({ envio: "nao", envioStatus: "nao_enviar", envioErro: null })
    .where(and(eq(t.demandaAnexos.id, a.id), inArray(t.demandaAnexos.envioStatus, ["na_fila", "falhou"])));
  if (afetadas(r) === 0) return { msg: "Este arquivo não está mais na fila." };
  await db.insert(t.demandaEventos).values({ demandaId: a.demandaId, usuarioId: s.userId, acao: "envio_cancelado", detalhe: { arquivo: a.nome } });
  atualizar(a.demandaId);
  return { ok: true, msg: "Envio cancelado." };
}

export async function excluirAnexo(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const a = await anexoDoEscritorio(s.escritorioId, Number(form.get("anexoId")));
  if (!a || !(await obterDemandaDetalhe(s, a.demandaId))) return { msg: "Arquivo não encontrado." };
  if (a.envioStatus === "enviado" && !s.perm.alterarPrazos) return { msg: "Este arquivo já foi enviado ao cliente; só quem pode desfazer baixas consegue excluí-lo." };
  await db.delete(t.demandaAnexos).where(eq(t.demandaAnexos.id, a.id));
  await removerArquivo(a.caminho);
  await db.insert(t.demandaEventos).values({ demandaId: a.demandaId, usuarioId: s.userId, acao: "anexo_excluido", detalhe: { arquivo: a.nome } });
  atualizar(a.demandaId);
  return { ok: true, msg: "Arquivo excluído." };
}

export async function enviarWhatsapp(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const a = await anexoDoEscritorio(s.escritorioId, Number(form.get("anexoId")));
  if (!a || !(await obterDemandaDetalhe(s, a.demandaId))) return { msg: "Arquivo não encontrado." };
  const r = await enviarAnexoWhatsapp(s.escritorioId, a.demandaId, a.id, s.userId, { tipo: "guia", manual: true });
  atualizar(a.demandaId);
  if (!r.enviados) return { msg: r.falhas.join(" ") || "Nada enviado." };
  return { ok: !r.falhas.length, msg: `Enviado pelo WhatsApp para ${r.enviados} contato(s).${r.falhas.length ? ` Falhas: ${r.falhas.join("; ")}` : ""}` };
}
