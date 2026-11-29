"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string>; id?: number } | null;

/** Salva o modelo e substitui todos os passos pelos enviados (processos já iniciados não mudam). */
export async function salvarModelo(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const id = Number(form.get("id")) || null;
  const nome = String(form.get("nome") ?? "").trim().slice(0, 150);
  const diasPrevistos = Math.max(0, Math.min(3650, Number(form.get("diasPrevistos")) || 0));
  let departamentoId = Number(form.get("departamentoId")) || null;
  const descricao = String(form.get("descricao") ?? "").trim().slice(0, 5000) || null;
  const ativo = form.get("ativo") === "on";
  if (nome.length < 3) return { erros: { nome: "Informe o nome do modelo" } };

  const titulos = form.getAll("p_titulo").map((v) => String(v).trim());
  const dias = form.getAll("p_dias").map((v) => Math.max(0, Math.min(3650, Number(v) || 0)));
  const resps = form.getAll("p_resp").map((v) => Number(v) || null);
  const auts = form.getAll("p_aut").map((v) => v === "1");
  const emails = form.getAll("p_email").map((v) => v === "1");
  const textos = form.getAll("p_texto").map((v) => String(v).trim().slice(0, 5000) || null);
  const opcoesL = form.getAll("p_opcoes").map((v) => String(v).split("\n").map((o) => o.trim().slice(0, 100)).filter(Boolean).slice(0, 10).join("\n") || null);
  const conds = form.getAll("p_cond").map((v) => Number(v) || null);
  const subs = form.getAll("p_sub").map((v) => Number(v) || null);
  const condOps = form.getAll("p_condop").map((v) => String(v).trim().slice(0, 100) || null);
  const descs = form.getAll("p_desc").map((v) => String(v).trim().slice(0, 5000) || null);
  const passos = titulos
    .map((titulo, i) => ({ titulo: titulo.slice(0, 200), diasAposInicio: dias[i] ?? 0, responsavelId: resps[i] ?? null, pedeAutorizacao: auts[i] ?? false, emailCliente: emails[i] ?? false, textoEmail: textos[i] ?? null, descricao: descs[i] ?? null, opcoes: opcoesL[i] ?? null, condOrdem: conds[i] ?? null, condOpcao: condOps[i] ?? null, subModeloId: subs[i] ?? null }))
    .filter((p) => p.titulo);
  // condição só vale se apontar para um passo de decisão anterior e para uma resposta que existe
  passos.forEach((p, i) => {
    const dec = p.condOrdem ? passos[p.condOrdem - 1] : undefined;
    const ok = dec && p.condOrdem! <= i && dec.opcoes && p.condOpcao && dec.opcoes.split("\n").includes(p.condOpcao);
    if (!ok) { p.condOrdem = null; p.condOpcao = null; }
  });
  if (!passos.length) return { erros: { passos: "Inclua pelo menos um passo" } };
  // sub-modelos: só do mesmo escritório e nunca o próprio modelo
  const pedidosSub = [...new Set(passos.map((p) => p.subModeloId).filter((x): x is number => Boolean(x)))];
  const subsOk = new Set(pedidosSub.length ? (await db.select({ id: t.processoModelos.id }).from(t.processoModelos).where(and(eq(t.processoModelos.escritorioId, s.escritorioId), inArray(t.processoModelos.id, pedidosSub)))).map((m) => m.id) : []);
  passos.forEach((p) => { if (p.subModeloId && (!subsOk.has(p.subModeloId) || p.subModeloId === id)) p.subModeloId = null; });

  const usuarios = new Set((await db.select({ id: t.usuarios.id }).from(t.usuarios).where(eq(t.usuarios.escritorioId, s.escritorioId))).map((u) => u.id));
  if (departamentoId) {
    const [d] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(eq(t.departamentos.id, departamentoId), eq(t.departamentos.escritorioId, s.escritorioId)));
    if (!d) departamentoId = null;
  }

  try {
    const modeloId = await db.transaction(async (tx) => {
      let mid = id;
      const valores = { nome, diasPrevistos, departamentoId, descricao, ativo, visivelPortal: form.get("visivelPortal") === "on" };
      if (mid) {
        const [m] = await tx.select({ id: t.processoModelos.id }).from(t.processoModelos).where(and(eq(t.processoModelos.id, mid), eq(t.processoModelos.escritorioId, s.escritorioId)));
        if (!m) throw new Error("Modelo não encontrado.");
        await tx.update(t.processoModelos).set(valores).where(eq(t.processoModelos.id, mid));
        await tx.delete(t.processoModeloPassos).where(eq(t.processoModeloPassos.modeloId, mid));
      } else {
        const [res] = await tx.insert(t.processoModelos).values({ ...valores, escritorioId: s.escritorioId });
        mid = (res as unknown as { insertId: number }).insertId;
      }
      await tx.insert(t.processoModeloPassos).values(
        passos.map((p, i) => ({ ...p, modeloId: mid!, ordem: i + 1, responsavelId: p.responsavelId && usuarios.has(p.responsavelId) ? p.responsavelId : null })),
      );
      return mid!;
    });
    revalidatePath("/processos/modelos");
    return { ok: true, msg: "Modelo salvo.", id: modeloId };
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { erros: { nome: "Já existe um modelo com esse nome" } };
    throw e;
  }
}
