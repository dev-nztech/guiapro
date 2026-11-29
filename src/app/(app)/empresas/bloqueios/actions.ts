"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string } | null;

export async function bloquearEmail(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const emails = String(form.get("emails") ?? "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)).slice(0, 200);
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 200) || null;
  if (!emails.length) return { msg: "Informe ao menos um e-mail válido." };
  await db.insert(t.emailBloqueados).values(emails.map((email) => ({ escritorioId: s.escritorioId, email, motivo }))).onDuplicateKeyUpdate({ set: { motivo } });
  revalidatePath("/empresas/bloqueios");
  return { ok: true, msg: `${emails.length} e-mail(s) bloqueado(s).` };
}

export async function desbloquearEmail(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  await db.delete(t.emailBloqueados).where(and(eq(t.emailBloqueados.id, Number(form.get("id"))), eq(t.emailBloqueados.escritorioId, s.escritorioId)));
  revalidatePath("/empresas/bloqueios");
  return { ok: true };
}
