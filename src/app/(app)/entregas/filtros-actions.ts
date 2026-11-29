"use server";
import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string } | null;

export async function salvarFiltro(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
  const consulta = String(form.get("consulta") ?? "").replace(/^\?/, "").slice(0, 2000);
  const tela = String(form.get("tela") ?? "entregas").slice(0, 40);
  if (nome.length < 2) return { msg: "Dê um nome ao filtro." };
  const u = new URLSearchParams(consulta);
  u.delete("p");
  const [{ n }] = await db.select({ n: count() }).from(t.filtrosSalvos).where(eq(t.filtrosSalvos.usuarioId, s.userId));
  if (n >= 30) return { msg: "Limite de 30 filtros salvos." };
  await db.insert(t.filtrosSalvos).values({ usuarioId: s.userId, tela, nome, consulta: u.toString(), noPainel: form.get("noPainel") === "on" });
  revalidatePath(`/${tela}`);
  revalidatePath("/painel");
  return { ok: true, msg: "Filtro salvo." };
}

export async function excluirFiltro(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  await db.delete(t.filtrosSalvos).where(and(eq(t.filtrosSalvos.id, Number(form.get("id"))), eq(t.filtrosSalvos.usuarioId, s.userId)));
  revalidatePath("/entregas");
  revalidatePath("/painel");
  return { ok: true };
}

export async function alternarPainel(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const id = Number(form.get("id"));
  const [f] = await db.select({ v: t.filtrosSalvos.noPainel }).from(t.filtrosSalvos).where(and(eq(t.filtrosSalvos.id, id), eq(t.filtrosSalvos.usuarioId, s.userId)));
  if (!f) return { msg: "Filtro não encontrado." };
  await db.update(t.filtrosSalvos).set({ noPainel: !f.v }).where(eq(t.filtrosSalvos.id, id));
  revalidatePath("/entregas");
  revalidatePath("/painel");
  return { ok: true };
}
