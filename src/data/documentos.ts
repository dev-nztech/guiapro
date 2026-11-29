import "server-only";
import { and, asc, count, desc, eq, inArray, like, lt, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

export type StatusCobranca = "pendente" | "recebido" | "validado" | "recusado" | "dispensado";
export const STATUS_COBRANCA: StatusCobranca[] = ["pendente", "recebido", "validado", "recusado", "dispensado"];
export const rotuloStatusCob: Record<StatusCobranca, string> = {
  pendente: "Pendente",
  recebido: "Recebido",
  validado: "Validado",
  recusado: "Recusado",
  dispensado: "Dispensado",
};

export interface FiltrosDocs {
  q?: string;
  status: StatusCobranca[];
  matrizId?: number;
  competencia?: string; // AAAA-MM
  vencidos?: boolean;
  pagina?: number;
}

export const POR_PAGINA_DOCS = 100;

export function filtrosDocs(sp: Record<string, string | string[] | undefined>): FiltrosDocs {
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const st = (Array.isArray(sp.status) ? sp.status : sp.status ? [sp.status] : []).filter((x): x is StatusCobranca => STATUS_COBRANCA.includes(x as StatusCobranca));
  const comp = um("comp");
  return {
    q: um("q")?.trim() || undefined,
    status: st.length ? st : ["pendente", "recebido", "recusado"],
    matrizId: Number(um("matriz")) || undefined,
    competencia: comp && /^\d{4}-\d{2}$/.test(comp) ? comp : undefined,
    vencidos: um("vencidos") === "1",
    pagina: Number(um("p")) || 1,
  };
}

function condicoes(s: Sessao, f: FiltrosDocs, hoje: string) {
  const c: (SQL | undefined)[] = [eq(t.docCobrancas.escritorioId, s.escritorioId), inArray(t.docCobrancas.status, f.status)];
  if (f.q) c.push(like(t.empresas.razaoSocial, `%${f.q}%`));
  if (f.matrizId) c.push(eq(t.docCobrancas.matrizId, f.matrizId));
  if (f.competencia) c.push(eq(t.docCobrancas.competencia, `${f.competencia}-01`));
  if (f.vencidos) c.push(and(inArray(t.docCobrancas.status, ["pendente", "recusado"]), lt(t.docCobrancas.vencimento, hoje)));
  return and(...c);
}

export async function listarCobrancas(s: Sessao, f: FiltrosDocs, hoje: string, limite = POR_PAGINA_DOCS) {
  const analisou = alias(t.usuarios, "analisou");
  const where = condicoes(s, f, hoje);
  const pagina = Math.max(1, f.pagina ?? 1);
  const [linhas, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.docCobrancas.id,
        nome: t.docCobrancas.nome,
        competencia: t.docCobrancas.competencia,
        vencimento: t.docCobrancas.vencimento,
        status: t.docCobrancas.status,
        motivo: t.docCobrancas.motivo,
        recebidoEm: t.docCobrancas.recebidoEm,
        lembreteEm: t.docCobrancas.lembreteEm,
        empresaId: t.empresas.id,
        empresa: t.empresas.razaoSocial,
        matriz: t.docMatrizes.nome,
        analisadoPor: analisou.nome,
      })
      .from(t.docCobrancas)
      .innerJoin(t.empresas, eq(t.empresas.id, t.docCobrancas.empresaId))
      .leftJoin(t.docMatrizes, eq(t.docMatrizes.id, t.docCobrancas.matrizId))
      .leftJoin(analisou, eq(analisou.id, t.docCobrancas.analisadoPor))
      .where(where)
      .orderBy(asc(t.empresas.razaoSocial), asc(t.docCobrancas.vencimento), asc(t.docCobrancas.nome))
      .limit(limite)
      .offset((pagina - 1) * limite),
    db.select({ total: count() }).from(t.docCobrancas).innerJoin(t.empresas, eq(t.empresas.id, t.docCobrancas.empresaId)).where(where),
  ]);
  const ids = linhas.map((l) => l.id);
  const arquivos = ids.length
    ? await db
        .select({ id: t.docCobrancaArquivos.id, cobrancaId: t.docCobrancaArquivos.cobrancaId, nome: t.docCobrancaArquivos.nomeOriginal })
        .from(t.docCobrancaArquivos)
        .where(inArray(t.docCobrancaArquivos.cobrancaId, ids))
        .orderBy(desc(t.docCobrancaArquivos.id))
    : [];
  return { linhas: linhas.map((l) => ({ ...l, arquivos: arquivos.filter((a) => a.cobrancaId === l.id) })), total, pagina };
}

export async function contadoresDocs(s: Sessao, hoje: string) {
  const [r] = await db
    .select({
      pendente: sql<number>`SUM(${t.docCobrancas.status} = 'pendente')`,
      vencido: sql<number>`SUM(${t.docCobrancas.status} IN ('pendente','recusado') AND ${t.docCobrancas.vencimento} < ${hoje})`,
      recebido: sql<number>`SUM(${t.docCobrancas.status} = 'recebido')`,
      recusado: sql<number>`SUM(${t.docCobrancas.status} = 'recusado')`,
      validado: sql<number>`SUM(${t.docCobrancas.status} = 'validado')`,
      dispensado: sql<number>`SUM(${t.docCobrancas.status} = 'dispensado')`,
    })
    .from(t.docCobrancas)
    .where(eq(t.docCobrancas.escritorioId, s.escritorioId));
  const n = (x: unknown) => Number(x ?? 0);
  return { pendente: n(r?.pendente), vencido: n(r?.vencido), recebido: n(r?.recebido), recusado: n(r?.recusado), validado: n(r?.validado), dispensado: n(r?.dispensado) };
}

export function listarMatrizes(s: Sessao) {
  return db
    .select({
      id: t.docMatrizes.id,
      nome: t.docMatrizes.nome,
      frequencia: t.docMatrizes.frequencia,
      diaVencimento: t.docMatrizes.diaVencimento,
      ativo: t.docMatrizes.ativo,
      departamento: t.departamentos.nome,
      itens: sql<number>`(SELECT COUNT(*) FROM doc_matriz_itens i WHERE i.matriz_id = ${t.docMatrizes.id} AND i.ativo = 1)`,
      empresas: sql<number>`(SELECT COUNT(*) FROM doc_matriz_empresas e WHERE e.matriz_id = ${t.docMatrizes.id})`,
    })
    .from(t.docMatrizes)
    .leftJoin(t.departamentos, eq(t.departamentos.id, t.docMatrizes.departamentoId))
    .where(eq(t.docMatrizes.escritorioId, s.escritorioId))
    .orderBy(asc(t.docMatrizes.nome));
}

export async function obterMatriz(s: Sessao, id: number) {
  const [m] = await db.select().from(t.docMatrizes).where(and(eq(t.docMatrizes.id, id), eq(t.docMatrizes.escritorioId, s.escritorioId)));
  if (!m) return null;
  const [itens, empresas] = await Promise.all([
    db.select().from(t.docMatrizItens).where(and(eq(t.docMatrizItens.matrizId, id), eq(t.docMatrizItens.ativo, true))).orderBy(asc(t.docMatrizItens.ordem)),
    db.select({ empresaId: t.docMatrizEmpresas.empresaId }).from(t.docMatrizEmpresas).where(eq(t.docMatrizEmpresas.matrizId, id)),
  ]);
  return { ...m, itens, empresaIds: empresas.map((e) => e.empresaId) };
}
