"use server";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { novoToken } from "@/lib/api-token";

export type Estado = { ok?: boolean; msg?: string; token?: string } | null;

export async function criarToken(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const nome = String(form.get("nome") ?? "").trim().slice(0, 100);
  const escopo = form.get("escopo") === "escrita" ? "escrita" : "leitura";
  if (nome.length < 3) return { msg: "Dê um nome ao token (ex.: Power BI, robô de guias)." };
  const ativos = await db.select({ id: t.apiTokens.id }).from(t.apiTokens).where(and(eq(t.apiTokens.escritorioId, s.escritorioId), isNull(t.apiTokens.revogadoEm)));
  if (ativos.length >= 20) return { msg: "Limite de 20 tokens ativos. Revogue os que não usa." };
  const n = novoToken();
  await db.insert(t.apiTokens).values({ escritorioId: s.escritorioId, nome, escopo, prefixo: n.prefixo, tokenHash: n.hash, criadoPor: s.userId });
  revalidatePath("/configuracoes/api");
  return { ok: true, msg: "Token criado. Copie agora: ele não aparece de novo.", token: n.token };
}

export async function revogarToken(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  await db
    .update(t.apiTokens)
    .set({ revogadoEm: new Date() })
    .where(and(eq(t.apiTokens.id, Number(form.get("id"))), eq(t.apiTokens.escritorioId, s.escritorioId), isNull(t.apiTokens.revogadoEm)));
  revalidatePath("/configuracoes/api");
  return { ok: true, msg: "Token revogado." };
}
