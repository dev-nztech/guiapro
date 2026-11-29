import "server-only";
import { and, asc, count, eq, inArray, like, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";
import type { RegraMes } from "@/lib/prazos";

export async function listarObrigacoes(s: Sessao, q = "", pagina = 1, porPagina = 25, grupoId?: number) {
  const filtro = and(
    eq(t.obrigacoes.escritorioId, s.escritorioId),
    q ? or(like(t.obrigacoes.nome, `%${q}%`), like(t.obrigacoes.mininome, `%${q}%`)) : undefined,
    grupoId ? eq(t.obrigacoes.grupoId, grupoId) : undefined,
  );
  const [linhas, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.obrigacoes.id,
        nome: t.obrigacoes.nome,
        mininome: t.obrigacoes.mininome,
        ativa: t.obrigacoes.ativa,
        passivelMulta: t.obrigacoes.passivelMulta,
        competenciaRef: t.obrigacoes.competenciaRef,
        lembrarDiasAntes: t.obrigacoes.lembrarDiasAntes,
        departamento: t.departamentos.nome,
        tipo: t.obrigacoes.tipo,
        grupo: t.obrigacaoGrupos.nome,
        empresas: sql<number>`(SELECT COUNT(*) FROM empresa_obrigacoes eo WHERE eo.obrigacao_id = ${t.obrigacoes.id})`,
      })
      .from(t.obrigacoes)
      .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
      .leftJoin(t.obrigacaoGrupos, eq(t.obrigacaoGrupos.id, t.obrigacoes.grupoId))
      .where(filtro)
      .orderBy(asc(t.obrigacoes.nome))
      .limit(porPagina)
      .offset((pagina - 1) * porPagina),
    db.select({ total: count() }).from(t.obrigacoes).where(filtro),
  ]);
  const prazos = linhas.length
    ? await db
        .select()
        .from(t.obrigacaoPrazos)
        .where(inArray(t.obrigacaoPrazos.obrigacaoId, linhas.map((l) => l.id)))
    : [];
  const porObrig = new Map<number, RegraMes[]>();
  for (const p of prazos) {
    const arr = porObrig.get(p.obrigacaoId) ?? Array.from({ length: 12 }, () => ({ tipo: "nao_tem", dia: null }) as RegraMes);
    arr[p.mes - 1] = { tipo: p.tipo, dia: p.dia };
    porObrig.set(p.obrigacaoId, arr);
  }
  return {
    total,
    linhas: linhas.map((l) => ({ ...l, prazos: porObrig.get(l.id) ?? [] })),
  };
}

export async function obterObrigacao(s: Sessao, id: number) {
  const [o] = await db
    .select()
    .from(t.obrigacoes)
    .where(and(eq(t.obrigacoes.id, id), eq(t.obrigacoes.escritorioId, s.escritorioId)))
    .limit(1);
  if (!o) return null;
  const [prazos, regimes] = await Promise.all([
    db.select().from(t.obrigacaoPrazos).where(eq(t.obrigacaoPrazos.obrigacaoId, id)),
    db.select({ id: t.regimeObrigacoes.regimeId }).from(t.regimeObrigacoes).where(eq(t.regimeObrigacoes.obrigacaoId, id)),
  ]);
  const meses: RegraMes[] = Array.from({ length: 12 }, () => ({ tipo: "nao_tem", dia: null }));
  for (const p of prazos) meses[p.mes - 1] = { tipo: p.tipo, dia: p.dia };
  return { ...o, prazos: meses, regimeIds: regimes.map((r) => r.id) };
}

export async function listarObrigacoesAtivas(s: Sessao) {
  return db
    .select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome, departamentoId: t.obrigacoes.departamentoId })
    .from(t.obrigacoes)
    .where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), eq(t.obrigacoes.ativa, true)))
    .orderBy(asc(t.obrigacoes.nome));
}
