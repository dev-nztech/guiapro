import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, t } from "@/db";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Token no formato pe_<48 hex>. O prefixo (8 primeiros caracteres) fica visível na lista; o resto só aparece uma vez. */
export function novoToken() {
  const token = `pe_${randomBytes(24).toString("hex")}`;
  return { token, prefixo: token.slice(0, 8), hash: hashToken(token) };
}

export interface ContextoApi { escritorioId: number; tokenId: number; escopo: "leitura" | "escrita" }

// Limite simples por token, em memória: 120 requisições por minuto.
const janela = new Map<number, { inicio: number; n: number }>();
const LIMITE_MIN = 120;

export function erroApi(status: number, mensagem: string, extra?: HeadersInit) {
  return Response.json({ erro: mensagem }, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

/** Valida o Bearer token. Devolve o contexto ou uma Response de erro pronta. */
export async function autenticarApi(req: Request, precisa: "leitura" | "escrita" = "leitura"): Promise<ContextoApi | Response> {
  const cab = req.headers.get("authorization") ?? "";
  const m = cab.match(/^Bearer\s+(pe_[0-9a-f]{48})$/i);
  if (!m) return erroApi(401, "Envie o cabeçalho Authorization: Bearer <token>.", { "WWW-Authenticate": "Bearer" });
  const [tk] = await db
    .select({ id: t.apiTokens.id, escritorioId: t.apiTokens.escritorioId, escopo: t.apiTokens.escopo })
    .from(t.apiTokens)
    .where(and(eq(t.apiTokens.tokenHash, hashToken(m[1].toLowerCase())), isNull(t.apiTokens.revogadoEm)))
    .limit(1);
  if (!tk) return erroApi(401, "Token inválido ou revogado.", { "WWW-Authenticate": "Bearer" });
  if (precisa === "escrita" && tk.escopo !== "escrita") return erroApi(403, "Este token é só de leitura.");

  const agora = Date.now();
  const j = janela.get(tk.id);
  if (!j || agora - j.inicio > 60_000) janela.set(tk.id, { inicio: agora, n: 1 });
  else if (++j.n > LIMITE_MIN) return erroApi(429, "Limite de 120 requisições por minuto atingido.", { "Retry-After": "60" });

  await db.update(t.apiTokens).set({ ultimoUso: new Date(), usos: sql`${t.apiTokens.usos} + 1` }).where(eq(t.apiTokens.id, tk.id));
  return { escritorioId: tk.escritorioId, tokenId: tk.id, escopo: tk.escopo };
}

export function paginacao(u: URLSearchParams) {
  const porPagina = Math.min(500, Math.max(1, Number(u.get("por_pagina")) || 100));
  const pagina = Math.max(1, Number(u.get("pagina")) || 1);
  return { porPagina, pagina, offset: (pagina - 1) * porPagina };
}

export const json = (dados: unknown, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "no-store" } });
