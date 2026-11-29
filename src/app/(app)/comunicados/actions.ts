"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string } | null;
const dataOk = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function salvarComunicado(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const id = Number(form.get("id")) || null;
  if (id) {
    const [c] = await db.select({ id: t.comunicados.id }).from(t.comunicados).where(and(eq(t.comunicados.id, id), eq(t.comunicados.escritorioId, s.escritorioId)));
    if (!c) return { msg: "Comunicado não encontrado." };
    if (form.get("excluir") === "1") {
      await db.delete(t.comunicados).where(eq(t.comunicados.id, id));
      revalidatePath("/comunicados");
      return { ok: true, msg: "Comunicado excluído." };
    }
  }
  const titulo = String(form.get("titulo") ?? "").trim().slice(0, 200);
  const texto = String(form.get("texto") ?? "").trim().slice(0, 20000);
  const destino = form.get("destino") === "selecionadas" ? "selecionadas" : "todas";
  const publicarEm = String(form.get("publicarEm") ?? "");
  const expiraEm = String(form.get("expiraEm") ?? "");
  const fixado = form.get("fixado") === "on";
  if (titulo.length < 3) return { msg: "Informe o título." };
  if (!texto) return { msg: "Escreva o texto do comunicado." };
  if (!dataOk(publicarEm)) return { msg: "Informe a data de publicação." };
  if (expiraEm && (!dataOk(expiraEm) || expiraEm < publicarEm)) return { msg: "A data de expiração deve ser depois da publicação." };

  let empresas = form.getAll("empresas").map(Number).filter(Boolean);
  if (destino === "selecionadas") {
    if (!empresas.length) return { msg: "Escolha pelo menos uma empresa ou publique para todas." };
    empresas = (await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), inArray(t.empresas.id, empresas)))).map((e) => e.id);
  }

  await db.transaction(async (tx) => {
    const valores = { titulo, texto, destino, fixado, publicarEm, expiraEm: expiraEm || null } as const;
    let cid = id;
    if (cid) await tx.update(t.comunicados).set(valores).where(eq(t.comunicados.id, cid));
    else {
      const [r] = await tx.insert(t.comunicados).values({ ...valores, escritorioId: s.escritorioId, criadoPor: s.userId });
      cid = (r as unknown as { insertId: number }).insertId;
    }
    await tx.delete(t.comunicadoEmpresas).where(eq(t.comunicadoEmpresas.comunicadoId, cid));
    if (destino === "selecionadas" && empresas.length) await tx.insert(t.comunicadoEmpresas).values(empresas.map((e) => ({ comunicadoId: cid!, empresaId: e })));
  });
  revalidatePath("/comunicados");
  return { ok: true, msg: id ? "Comunicado salvo." : "Comunicado publicado no portal." };
}

export async function salvarEvento(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const id = Number(form.get("id")) || null;
  if (id) {
    await db.delete(t.calendarioEventos).where(and(eq(t.calendarioEventos.id, id), eq(t.calendarioEventos.escritorioId, s.escritorioId)));
    revalidatePath("/comunicados");
    return { ok: true, msg: "Evento excluído." };
  }
  const data = String(form.get("data") ?? "");
  const titulo = String(form.get("titulo") ?? "").trim().slice(0, 200);
  const descricao = String(form.get("descricao") ?? "").trim().slice(0, 2000) || null;
  let empresaId = Number(form.get("empresaId")) || null;
  if (!dataOk(data)) return { msg: "Informe a data." };
  if (titulo.length < 3) return { msg: "Informe o título do evento." };
  if (empresaId) {
    const [e] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
    if (!e) empresaId = null;
  }
  await db.insert(t.calendarioEventos).values({ escritorioId: s.escritorioId, empresaId, data, titulo, descricao, criadoPor: s.userId });
  revalidatePath("/comunicados");
  return { ok: true, msg: "Evento incluído no calendário do portal." };
}
