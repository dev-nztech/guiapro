// AC Docs: geração das cobranças de documentos, recebimento de arquivos, links de envio e lembretes.
import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { diasNoMes, isoDe, addDias } from "./prazos";
import { salvarArquivo } from "./arquivos";
import { enviarGuia, smtpConfigurado } from "./email";
import { competencia as rotuloCompetencia, dataCurta } from "./formato";

/** Competência usada nas matrizes de envio único (não tem mês). */
export const COMPETENCIA_UNICA = "2000-01-01";
export const rotuloComp = (c: string) => (c === COMPETENCIA_UNICA ? "Única" : rotuloCompetencia(c));

const hashToken = (tk: string) => createHash("sha256").update(tk).digest("hex");
const baseUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** Mês anterior ao de `hoje` (primeiro dia) e o vencimento no mês corrente. */
export function datasDoMes(hoje: string, diaVencimento: number) {
  const [a, m] = hoje.split("-").map(Number);
  const ant = m === 1 ? { a: a - 1, m: 12 } : { a, m: m - 1 };
  return { competencia: isoDe(ant.a, ant.m, 1), vencimento: isoDe(a, m, Math.min(diaVencimento, diasNoMes(a, m))) };
}

/** Cria as cobranças do mês (idempotente). Mensais: documentos do mês anterior; únicas: uma vez por empresa. */
export async function gerarCobrancas(escritorioId: number, hoje: string): Promise<{ criadas: number }> {
  const linhas = await db
    .select({
      matrizId: t.docMatrizes.id,
      frequencia: t.docMatrizes.frequencia,
      dia: t.docMatrizes.diaVencimento,
      itemId: t.docMatrizItens.id,
      nome: t.docMatrizItens.nome,
      empresaId: t.docMatrizEmpresas.empresaId,
    })
    .from(t.docMatrizes)
    .innerJoin(t.docMatrizItens, and(eq(t.docMatrizItens.matrizId, t.docMatrizes.id), eq(t.docMatrizItens.ativo, true)))
    .innerJoin(t.docMatrizEmpresas, eq(t.docMatrizEmpresas.matrizId, t.docMatrizes.id))
    .innerJoin(t.empresas, and(eq(t.empresas.id, t.docMatrizEmpresas.empresaId), eq(t.empresas.ativa, true)))
    .where(and(eq(t.docMatrizes.escritorioId, escritorioId), eq(t.docMatrizes.ativo, true)));
  if (!linhas.length) return { criadas: 0 };
  const valores = linhas.map((l) => {
    const { competencia, vencimento } = datasDoMes(hoje, l.dia);
    const unica = l.frequencia === "unica";
    return {
      escritorioId,
      empresaId: l.empresaId,
      matrizId: l.matrizId,
      itemId: l.itemId,
      nome: l.nome,
      competencia: unica ? COMPETENCIA_UNICA : competencia,
      vencimento: unica && vencimento < hoje ? addDias(hoje, 10) : vencimento,
    };
  });
  const [{ antes }] = await db.select({ antes: sql<number>`COUNT(*)` }).from(t.docCobrancas).where(eq(t.docCobrancas.escritorioId, escritorioId));
  for (let i = 0; i < valores.length; i += 500)
    await db.insert(t.docCobrancas).values(valores.slice(i, i + 500)).onDuplicateKeyUpdate({ set: { id: sql`id` } });
  const [{ depois }] = await db.select({ depois: sql<number>`COUNT(*)` }).from(t.docCobrancas).where(eq(t.docCobrancas.escritorioId, escritorioId));
  return { criadas: Number(depois) - Number(antes) };
}

/** Grava os arquivos e marca a cobrança como recebida. */
export async function receberArquivos(cobrancaId: number, arquivos: File[], autor: { contatoId?: number | null; usuarioId?: number | null }) {
  for (const f of arquivos) {
    const rel = await salvarArquivo(f);
    await db.insert(t.docCobrancaArquivos).values({
      cobrancaId,
      arquivoPath: rel,
      nomeOriginal: f.name.slice(0, 255),
      mime: f.type,
      tamanhoBytes: f.size,
      contatoId: autor.contatoId ?? null,
      usuarioId: autor.usuarioId ?? null,
    });
  }
  await db
    .update(t.docCobrancas)
    .set({ status: "recebido", recebidoEm: new Date(), motivo: null })
    .where(and(eq(t.docCobrancas.id, cobrancaId), inArray(t.docCobrancas.status, ["pendente", "recusado", "recebido"])));
}

/** Link de envio sem login, válido por 60 dias. Devolve a URL completa. */
export async function criarLinkEnvio(escritorioId: number, empresaId: number, usuarioId: number | null): Promise<string> {
  const token = randomBytes(24).toString("hex");
  await db.delete(t.docLinks).where(lt(t.docLinks.expiraEm, new Date()));
  await db.insert(t.docLinks).values({ tokenHash: hashToken(token), escritorioId, empresaId, expiraEm: new Date(Date.now() + 60 * 86400000), criadoPor: usuarioId });
  return `${baseUrl()}/envio/${token}`;
}

export async function empresaDoLink(token: string) {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const [r] = await db
    .select({ empresaId: t.docLinks.empresaId, escritorioId: t.docLinks.escritorioId, empresa: t.empresas.razaoSocial, escritorio: t.escritorios.nome })
    .from(t.docLinks)
    .innerJoin(t.empresas, eq(t.empresas.id, t.docLinks.empresaId))
    .innerJoin(t.escritorios, eq(t.escritorios.id, t.docLinks.escritorioId))
    .where(and(eq(t.docLinks.tokenHash, hashToken(token)), gt(t.docLinks.expiraEm, new Date()), eq(t.empresas.ativa, true)))
    .limit(1);
  return r ?? null;
}

/** Cobranças que o cliente ainda precisa enviar (pendentes ou recusadas). */
export function cobrancasAbertasDaEmpresa(escritorioId: number, empresaId: number) {
  return db
    .select({
      id: t.docCobrancas.id,
      nome: t.docCobrancas.nome,
      competencia: t.docCobrancas.competencia,
      vencimento: t.docCobrancas.vencimento,
      status: t.docCobrancas.status,
      motivo: t.docCobrancas.motivo,
      descricao: t.docMatrizItens.descricao,
    })
    .from(t.docCobrancas)
    .leftJoin(t.docMatrizItens, eq(t.docMatrizItens.id, t.docCobrancas.itemId))
    .where(and(eq(t.docCobrancas.escritorioId, escritorioId), eq(t.docCobrancas.empresaId, empresaId), inArray(t.docCobrancas.status, ["pendente", "recusado"])))
    .orderBy(asc(t.docCobrancas.vencimento), asc(t.docCobrancas.nome));
}

/**
 * Lembretes por e-mail: um por empresa, com tudo que está pendente e já entrou na janela de aviso
 * (vencimento − dias de lembrete ≤ hoje). No máximo um lembrete a cada 3 dias por cobrança.
 */
export async function enviarLembretes(escritorioId: number, hoje: string): Promise<{ empresas: number; itens: number; aviso?: string }> {
  if (!smtpConfigurado()) return { empresas: 0, itens: 0, aviso: "E-mail não configurado." };
  const limiteReenvio = new Date(Date.now() - 3 * 86400000);
  const pend = await db
    .select({
      id: t.docCobrancas.id,
      empresaId: t.docCobrancas.empresaId,
      empresa: t.empresas.razaoSocial,
      nome: t.docCobrancas.nome,
      competencia: t.docCobrancas.competencia,
      vencimento: t.docCobrancas.vencimento,
      status: t.docCobrancas.status,
      motivo: t.docCobrancas.motivo,
    })
    .from(t.docCobrancas)
    .innerJoin(t.empresas, eq(t.empresas.id, t.docCobrancas.empresaId))
    .innerJoin(t.docMatrizes, eq(t.docMatrizes.id, t.docCobrancas.matrizId))
    .where(
      and(
        eq(t.docCobrancas.escritorioId, escritorioId),
        inArray(t.docCobrancas.status, ["pendente", "recusado"]),
        lte(sql`DATE_SUB(${t.docCobrancas.vencimento}, INTERVAL ${t.docMatrizes.lembrarDiasAntes} DAY)`, hoje),
        or(isNull(t.docCobrancas.lembreteEm), lt(t.docCobrancas.lembreteEm, limiteReenvio)),
      ),
    );
  const grupos = new Map<number, typeof pend>();
  for (const p of pend) grupos.set(p.empresaId, [...(grupos.get(p.empresaId) ?? []), p]);
  let empresas = 0;
  let itens = 0;
  for (const [empresaId, lista] of grupos) {
    const contatos = await db
      .select({ email: t.contatos.email })
      .from(t.contatos)
      .where(and(eq(t.contatos.empresaId, empresaId), eq(t.contatos.recebeGuias, true)));
    const para = contatos.map((c) => c.email).filter((e): e is string => Boolean(e));
    if (!para.length) continue;
    const link = await criarLinkEnvio(escritorioId, empresaId, null);
    const linhas = lista.map((c) => `• ${c.nome} (${rotuloComp(c.competencia)}) — até ${dataCurta(c.vencimento)}${c.vencimento < hoje ? " — VENCIDO" : ""}${c.status === "recusado" ? ` — reenviar: ${c.motivo ?? "recusado"}` : ""}`);
    try {
      await enviarGuia({
        escritorioId,
        empresaId,
        para,
        assunto: `Documentos pendentes – ${lista[0].empresa}`,
        texto: `Olá,\n\nAinda não recebemos os documentos abaixo:\n\n${linhas.join("\n")}\n\nEnvie pelo link (não precisa de senha):\n${link}\n\nObrigado!`,
        anexos: [],
      });
      await db.update(t.docCobrancas).set({ lembreteEm: new Date() }).where(inArray(t.docCobrancas.id, lista.map((c) => c.id)));
      empresas++;
      itens += lista.length;
    } catch {
      /* segue para a próxima empresa; tenta de novo na próxima rodada */
    }
  }
  return { empresas, itens };
}
