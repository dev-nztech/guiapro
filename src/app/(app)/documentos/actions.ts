"use server";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { criarLinkEnvio, enviarLembretes, gerarCobrancas } from "@/lib/docs-servico";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string>; id?: number; link?: string } | null;

export async function analisar(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.documentos >= 1);
  const id = Number(form.get("id"));
  const acao = String(form.get("acao"));
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 500);
  const status = acao === "validar" ? "validado" : acao === "recusar" ? "recusado" : acao === "dispensar" ? "dispensado" : acao === "reabrir" ? "pendente" : null;
  if (!status) return { msg: "Ação inválida." };
  if (status === "recusado" && motivo.length < 3) return { msg: "Diga ao cliente por que o documento foi recusado." };
  await db
    .update(t.docCobrancas)
    .set({ status, motivo: status === "recusado" || status === "dispensado" ? motivo || null : null, analisadoEm: new Date(), analisadoPor: s.userId, lembreteEm: status === "recusado" ? null : undefined })
    .where(and(eq(t.docCobrancas.id, id), eq(t.docCobrancas.escritorioId, s.escritorioId)));
  revalidatePath("/documentos");
  return { ok: true };
}

export async function loteDocs(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const ids = [...new Set(form.getAll("ids").map(Number).filter((n) => n > 0))].slice(0, 1000);
  const acao = String(form.get("acao"));
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 500) || null;
  if (!ids.length) return { msg: "Nada selecionado." };
  const status = acao === "validar" ? "validado" : acao === "dispensar" ? "dispensado" : null;
  if (!status) return { msg: "Escolha o que fazer." };
  await db
    .update(t.docCobrancas)
    .set({ status, motivo: status === "dispensado" ? motivo : null, analisadoEm: new Date(), analisadoPor: s.userId })
    .where(and(inArray(t.docCobrancas.id, ids), eq(t.docCobrancas.escritorioId, s.escritorioId)));
  revalidatePath("/documentos");
  return { ok: true, msg: `${ids.length} documento(s) ${status === "validado" ? "validado(s)" : "dispensado(s)"}.` };
}

export async function gerarCobrancasAgora(): Promise<Estado> {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const r = await gerarCobrancas(s.escritorioId, hojeIso());
  revalidatePath("/documentos");
  return { ok: true, msg: `${r.criadas} cobrança(s) nova(s).` };
}

export async function lembretesAgora(): Promise<Estado> {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const r = await enviarLembretes(s.escritorioId, hojeIso());
  revalidatePath("/documentos");
  if (r.aviso) return { msg: r.aviso };
  return { ok: true, msg: r.empresas ? `Lembrete enviado para ${r.empresas} empresa(s), ${r.itens} documento(s).` : "Nenhum lembrete a enviar agora (nada na janela de aviso ou já lembrado nos últimos 3 dias)." };
}

export async function gerarLink(empresaId: number): Promise<Estado> {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const [e] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!e) return { msg: "Empresa não encontrada." };
  return { ok: true, link: await criarLinkEnvio(s.escritorioId, empresaId, s.userId) };
}

/** Salva a matriz. Itens existentes mantêm o id (histórico); removidos ficam inativos. */
export async function salvarMatriz(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const id = Number(form.get("id")) || null;
  const nome = String(form.get("nome") ?? "").trim().slice(0, 150);
  const frequencia = form.get("frequencia") === "unica" ? "unica" : "mensal";
  const diaVencimento = Math.min(31, Math.max(1, Number(form.get("diaVencimento")) || 10));
  const lembrarDiasAntes = Math.min(30, Math.max(0, Number(form.get("lembrarDiasAntes")) || 0));
  let departamentoId = Number(form.get("departamentoId")) || null;
  const ativo = form.get("ativo") === "on";
  if (nome.length < 3) return { erros: { nome: "Informe o nome" } };
  const itemIds = form.getAll("i_id").map((v) => Number(v) || null);
  const itemNomes = form.getAll("i_nome").map((v) => String(v).trim().slice(0, 150));
  const itemDescs = form.getAll("i_desc").map((v) => String(v).trim().slice(0, 500) || null);
  const itens = itemNomes.map((n, i) => ({ id: itemIds[i], nome: n, descricao: itemDescs[i] ?? null })).filter((x) => x.nome);
  if (!itens.length) return { erros: { itens: "Inclua pelo menos um documento" } };
  const empresaIds = [...new Set(form.getAll("empresas").map(Number).filter(Boolean))];
  if (departamentoId) {
    const [d] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(eq(t.departamentos.id, departamentoId), eq(t.departamentos.escritorioId, s.escritorioId)));
    if (!d) departamentoId = null;
  }
  const validas = empresaIds.length
    ? (await db.select({ id: t.empresas.id }).from(t.empresas).where(and(inArray(t.empresas.id, empresaIds), eq(t.empresas.escritorioId, s.escritorioId)))).map((e) => e.id)
    : [];
  try {
    const mid = await db.transaction(async (tx) => {
      const valores = { nome, frequencia: frequencia as "mensal" | "unica", diaVencimento, lembrarDiasAntes, departamentoId, ativo };
      let matrizId = id;
      if (matrizId) {
        const [m] = await tx.select({ id: t.docMatrizes.id }).from(t.docMatrizes).where(and(eq(t.docMatrizes.id, matrizId), eq(t.docMatrizes.escritorioId, s.escritorioId)));
        if (!m) throw new Error("Matriz não encontrada.");
        await tx.update(t.docMatrizes).set(valores).where(eq(t.docMatrizes.id, matrizId));
      } else {
        const [res] = await tx.insert(t.docMatrizes).values({ ...valores, escritorioId: s.escritorioId });
        matrizId = (res as unknown as { insertId: number }).insertId;
      }
      const mantidos = itens.filter((x) => x.id).map((x) => x.id!) as number[];
      await tx
        .update(t.docMatrizItens)
        .set({ ativo: false })
        .where(and(eq(t.docMatrizItens.matrizId, matrizId!), mantidos.length ? notInArray(t.docMatrizItens.id, mantidos) : undefined));
      for (const [i, item] of itens.entries()) {
        if (item.id)
          await tx.update(t.docMatrizItens).set({ nome: item.nome, descricao: item.descricao, ordem: i + 1, ativo: true }).where(and(eq(t.docMatrizItens.id, item.id), eq(t.docMatrizItens.matrizId, matrizId!)));
        else await tx.insert(t.docMatrizItens).values({ matrizId: matrizId!, ordem: i + 1, nome: item.nome, descricao: item.descricao });
      }
      await tx.delete(t.docMatrizEmpresas).where(eq(t.docMatrizEmpresas.matrizId, matrizId!));
      if (validas.length) await tx.insert(t.docMatrizEmpresas).values(validas.map((empresaId) => ({ matrizId: matrizId!, empresaId })));
      return matrizId!;
    });
    revalidatePath("/documentos/matrizes");
    return { ok: true, id: mid, msg: `Matriz salva, com ${validas.length} empresa(s). As cobranças saem no botão "Gerar cobranças" ou na rotina diária.` };
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { erros: { nome: "Já existe uma matriz com esse nome" } };
    throw e;
  }
}
