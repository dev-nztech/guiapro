"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { limparCampos } from "@/lib/formularios";

export type Estado = { ok?: boolean; msg?: string } | null;

export async function salvarFormulario(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.solicitacoes >= 2);
  const id = Number(form.get("id")) || null;
  if (id && form.get("excluir") === "1") {
    await db.delete(t.solicitacaoFormularios).where(and(eq(t.solicitacaoFormularios.id, id), eq(t.solicitacaoFormularios.escritorioId, s.escritorioId)));
    revalidatePath("/solicitacoes/formularios");
    return { ok: true, msg: "Formulário excluído." };
  }
  const nome = String(form.get("nome") ?? "").trim().slice(0, 120);
  if (nome.length < 3) return { msg: "Dê um nome ao formulário (ex.: Admissão de funcionário)." };
  let campos;
  try {
    campos = limparCampos(JSON.parse(String(form.get("campos") ?? "[]")));
  } catch {
    return { msg: "Campos inválidos." };
  }
  if (!campos.length) return { msg: "Inclua ao menos um campo com rótulo." };
  let departamentoId = Number(form.get("departamentoId")) || null;
  if (departamentoId) {
    const [d] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(eq(t.departamentos.id, departamentoId), eq(t.departamentos.escritorioId, s.escritorioId)));
    if (!d) departamentoId = null;
  }
  const valores = { nome, descricao: String(form.get("descricao") ?? "").trim().slice(0, 500) || null, departamentoId, campos, ativo: form.get("ativo") === "on" };
  if (id) await db.update(t.solicitacaoFormularios).set(valores).where(and(eq(t.solicitacaoFormularios.id, id), eq(t.solicitacaoFormularios.escritorioId, s.escritorioId)));
  else await db.insert(t.solicitacaoFormularios).values({ ...valores, escritorioId: s.escritorioId });
  revalidatePath("/solicitacoes/formularios");
  return { ok: true, msg: "Formulário salvo. Ele aparece no portal em Nova solicitação." };
}
