import "server-only";
import { and, asc, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";
import type { SessaoPortal } from "./portal";

export function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

// ---------- escritório ----------

export async function listarComunicados(s: Sessao) {
  const linhas = await db
    .select({
      id: t.comunicados.id,
      titulo: t.comunicados.titulo,
      texto: t.comunicados.texto,
      destino: t.comunicados.destino,
      fixado: t.comunicados.fixado,
      publicarEm: t.comunicados.publicarEm,
      expiraEm: t.comunicados.expiraEm,
      autor: t.usuarios.nome,
      leituras: sql<number>`(SELECT COUNT(*) FROM comunicado_leituras cl WHERE cl.comunicado_id = ${t.comunicados.id})`,
      empresasIds: sql<string | null>`(SELECT GROUP_CONCAT(ce.empresa_id) FROM comunicado_empresas ce WHERE ce.comunicado_id = ${t.comunicados.id})`,
    })
    .from(t.comunicados)
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.comunicados.criadoPor))
    .where(eq(t.comunicados.escritorioId, s.escritorioId))
    .orderBy(desc(t.comunicados.fixado), desc(t.comunicados.publicarEm), desc(t.comunicados.id))
    .limit(200);
  return linhas.map((l) => ({
    ...l,
    leituras: Number(l.leituras),
    empresasIds: l.empresasIds ? l.empresasIds.split(",").map(Number) : [],
  }));
}

export function listarEventos(s: Sessao, inicio: string, fim: string) {
  return db
    .select({ id: t.calendarioEventos.id, data: t.calendarioEventos.data, titulo: t.calendarioEventos.titulo, descricao: t.calendarioEventos.descricao, empresaId: t.calendarioEventos.empresaId, empresa: t.empresas.razaoSocial })
    .from(t.calendarioEventos)
    .leftJoin(t.empresas, eq(t.empresas.id, t.calendarioEventos.empresaId))
    .where(and(eq(t.calendarioEventos.escritorioId, s.escritorioId), gte(t.calendarioEventos.data, inicio), lte(t.calendarioEventos.data, fim)))
    .orderBy(asc(t.calendarioEventos.data));
}

// ---------- portal ----------

/** Comunicados visíveis para a empresa do contato: publicados, não expirados, para todas ou para ela. */
function condPortal(sp: SessaoPortal, hoje: string) {
  return and(
    eq(t.comunicados.escritorioId, sp.escritorioId),
    lte(t.comunicados.publicarEm, hoje),
    or(isNull(t.comunicados.expiraEm), gte(t.comunicados.expiraEm, hoje)),
    or(
      eq(t.comunicados.destino, "todas"),
      sql`EXISTS (SELECT 1 FROM comunicado_empresas ce WHERE ce.comunicado_id = ${t.comunicados.id} AND ce.empresa_id = ${sp.empresaId})`,
    ),
  );
}

export async function comunicadosDoPortal(sp: SessaoPortal) {
  const hoje = hojeSP();
  const linhas = await db
    .select({
      id: t.comunicados.id,
      titulo: t.comunicados.titulo,
      texto: t.comunicados.texto,
      fixado: t.comunicados.fixado,
      publicarEm: t.comunicados.publicarEm,
      lido: sql<number>`EXISTS (SELECT 1 FROM comunicado_leituras cl WHERE cl.comunicado_id = ${t.comunicados.id} AND cl.contato_id = ${sp.contatoId})`,
    })
    .from(t.comunicados)
    .where(condPortal(sp, hoje))
    .orderBy(desc(t.comunicados.fixado), desc(t.comunicados.publicarEm), desc(t.comunicados.id))
    .limit(100);
  return linhas.map((l) => ({ ...l, lido: Boolean(Number(l.lido)) }));
}

export async function contarComunicadosNovos(sp: SessaoPortal): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(t.comunicados)
    .where(and(condPortal(sp, hojeSP()), sql`NOT EXISTS (SELECT 1 FROM comunicado_leituras cl WHERE cl.comunicado_id = ${t.comunicados.id} AND cl.contato_id = ${sp.contatoId})`));
  return Number(r?.n ?? 0);
}

export async function marcarComunicadosLidos(sp: SessaoPortal, ids: number[]) {
  if (!ids.length) return;
  await db
    .insert(t.comunicadoLeituras)
    .values(ids.map((id) => ({ comunicadoId: id, contatoId: sp.contatoId })))
    .onDuplicateKeyUpdate({ set: { comunicadoId: sql`comunicado_id` } });
}

export type ItemCalendario = { data: string; tipo: "vencimento" | "evento" | "feriado"; titulo: string; detalhe?: string | null; entregue?: boolean };

/** Vencimentos das obrigações da empresa, eventos do escritório e feriados nacionais no intervalo. */
export async function calendarioDoPortal(sp: SessaoPortal, inicio: string, fim: string): Promise<ItemCalendario[]> {
  const [venc, eventos, feriados] = await Promise.all([
    db
      .select({ data: t.demandas.prazoLegal, obrigacao: t.obrigacoes.nome, status: t.demandas.status })
      .from(t.demandas)
      .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
      .where(and(eq(t.demandas.empresaId, sp.empresaId), eq(t.demandas.escritorioId, sp.escritorioId), gte(t.demandas.prazoLegal, inicio), lte(t.demandas.prazoLegal, fim), sql`${t.demandas.status} <> 'dispensada'`)),
    db
      .select({ data: t.calendarioEventos.data, titulo: t.calendarioEventos.titulo, descricao: t.calendarioEventos.descricao })
      .from(t.calendarioEventos)
      .where(and(eq(t.calendarioEventos.escritorioId, sp.escritorioId), gte(t.calendarioEventos.data, inicio), lte(t.calendarioEventos.data, fim), or(isNull(t.calendarioEventos.empresaId), eq(t.calendarioEventos.empresaId, sp.empresaId)))),
    db
      .select({ data: t.feriados.data, nome: t.feriados.descricao })
      .from(t.feriados)
      .where(and(eq(t.feriados.abrangencia, "nacional"), gte(t.feriados.data, inicio), lte(t.feriados.data, fim))),
  ]);
  return [
    ...feriados.map((f) => ({ data: f.data, tipo: "feriado" as const, titulo: f.nome })),
    ...eventos.map((e) => ({ data: e.data, tipo: "evento" as const, titulo: e.titulo, detalhe: e.descricao })),
    ...venc.map((v) => ({ data: v.data, tipo: "vencimento" as const, titulo: v.obrigacao, entregue: v.status === "entregue" })),
  ].sort((a, b) => a.data.localeCompare(b.data));
}
