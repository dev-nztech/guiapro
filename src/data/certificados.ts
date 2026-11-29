import "server-only";
import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import { diasAte, lerLimites, situacao, type SituacaoCert } from "@/lib/certificados";
import { hojeSP } from "./comunicados";
import type { Sessao } from "./sessao";

export interface FiltroCert { situacao?: SituacaoCert | "a_vencer" | ""; empresaId?: number; busca?: string }

export function filtrosCert(sp: Record<string, string | string[] | undefined>): FiltroCert {
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) ?? "";
  const sit = um("situacao");
  return {
    situacao: (["vencido", "critico", "atencao", "ok", "renovado", "a_vencer"].includes(sit) ? sit : "") as FiltroCert["situacao"],
    empresaId: Number(um("empresa")) || undefined,
    busca: um("q").trim().slice(0, 100) || undefined,
  };
}

export async function limitesDoEscritorio(escritorioId: number) {
  const [cfg] = await db.select({ dias: t.configuracoes.certAvisoDias }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  return lerLimites(cfg?.dias);
}

export async function listarCertificados(s: Sessao, f: FiltroCert = {}) {
  const hoje = hojeSP();
  const limites = await limitesDoEscritorio(s.escritorioId);
  const cond: SQL[] = [eq(t.certificados.escritorioId, s.escritorioId)];
  if (f.empresaId) cond.push(eq(t.certificados.empresaId, f.empresaId));
  if (f.busca) {
    const q = `%${f.busca}%`;
    const dig = f.busca.replace(/\D/g, "");
    cond.push(sql`(${t.certificados.titular} LIKE ${q} OR ${t.empresas.razaoSocial} LIKE ${q}${dig.length >= 3 ? sql` OR ${t.certificados.documento} LIKE ${`%${dig}%`}` : sql``})`);
  }
  const linhas = await db
    .select({
      c: t.certificados,
      empresa: t.empresas.razaoSocial,
      responsavel: t.usuarios.nome,
    })
    .from(t.certificados)
    .leftJoin(t.empresas, eq(t.empresas.id, t.certificados.empresaId))
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.certificados.responsavelId))
    .where(and(...cond))
    .orderBy(asc(t.certificados.renovado), asc(t.certificados.validoAte))
    .limit(2000);
  const todos = linhas.map(({ c: { arquivoCifrado, senhaCifrada, ...c }, empresa, responsavel }) => {
    const dias = diasAte(hoje, c.validoAte);
    // o arquivo e a senha (cifrados) nunca saem do servidor: a tela só sabe se existem
    return { ...c, temArquivo: Boolean(arquivoCifrado), temSenha: Boolean(senhaCifrada), empresa, responsavel, dias, situacao: situacao(dias, c.renovado, limites) };
  });
  const contagem = { vencido: 0, critico: 0, atencao: 0, ok: 0, renovado: 0 } as Record<SituacaoCert, number>;
  todos.forEach((x) => contagem[x.situacao]++);
  const filtrados = !f.situacao
    ? todos.filter((x) => x.situacao !== "renovado")
    : f.situacao === "a_vencer"
      ? todos.filter((x) => x.situacao === "critico" || x.situacao === "atencao")
      : todos.filter((x) => x.situacao === f.situacao);
  return { linhas: filtrados, contagem, limites };
}

/** Para o painel e o menu: quantos vencidos ou dentro do maior limite de aviso. */
export async function resumoCertificados(s: Sessao) {
  const limites = await limitesDoEscritorio(s.escritorioId);
  const hoje = hojeSP();
  const [r] = await db
    .select({
      vencidos: sql<number>`SUM(${t.certificados.validoAte} < ${hoje})`,
      aVencer: sql<number>`SUM(${t.certificados.validoAte} >= ${hoje} AND DATEDIFF(${t.certificados.validoAte}, ${hoje}) <= ${Math.max(...limites)})`,
    })
    .from(t.certificados)
    .where(and(eq(t.certificados.escritorioId, s.escritorioId), eq(t.certificados.renovado, false)));
  return { vencidos: Number(r?.vencidos ?? 0), aVencer: Number(r?.aVencer ?? 0), limite: Math.max(...limites) };
}
