// Envelope de leitura: cada anexo enviado ganha um link próprio; abrir o link baixa a guia e registra a leitura.
import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, t } from "@/db";

export async function linksDeLeitura(anexoIds: number[]): Promise<string> {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (!base || !anexoIds.length) return "";
  const atuais = await db.select({ id: t.demandaAnexos.id, nome: t.demandaAnexos.nomeOriginal, token: t.demandaAnexos.tokenLeitura }).from(t.demandaAnexos).where(inArray(t.demandaAnexos.id, anexoIds));
  const linhas: string[] = [];
  for (const a of atuais) {
    let token = a.token;
    if (!token) {
      token = randomBytes(16).toString("hex");
      await db.update(t.demandaAnexos).set({ tokenLeitura: token }).where(and(eq(t.demandaAnexos.id, a.id), isNull(t.demandaAnexos.tokenLeitura)));
    }
    linhas.push(`• ${a.nome}: ${base}/g/${token}`);
  }
  return `\n\nSe o anexo não abrir, baixe por aqui:\n${linhas.join("\n")}`;
}
