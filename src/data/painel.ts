import "server-only";
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";
import { condVisibilidade } from "./demandas";
import { addDias } from "@/lib/prazos";

const num = (x: unknown) => Number(x ?? 0);

/** Contadores do painel, sempre respeitando o que a pessoa pode ver. */
export async function indicadores(s: Sessao, hoje: string) {
  const em7 = addDias(hoje, 7);
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  const base: (SQL | undefined)[] = [eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s)];
  const mesBaixa = sql`DATE(CONVERT_TZ(COALESCE(${t.demandas.entregueEm}, ${t.demandas.dispensadaEm}), '+00:00', '-03:00')) >= ${inicioMes}`;

  const [c] = await db
    .select({
      atrasadas: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} < ${hoje})`,
      venceHoje: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} = ${hoje})`,
      tecnicoVencido: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoTecnico} < ${hoje} AND ${t.demandas.prazoLegal} >= ${hoje})`,
      proximos7: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} > ${hoje} AND ${t.demandas.prazoLegal} <= ${em7})`,
      entreguesMes: sql<number>`SUM(${t.demandas.status} = 'entregue' AND ${mesBaixa})`,
      dispensadasMes: sql<number>`SUM(${t.demandas.status} = 'dispensada' AND ${mesBaixa})`,
    })
    .from(t.demandas)
    .where(and(...base));

  const resp = alias(t.usuarios, "resp");
  const porResponsavel = await db
    .select({
      id: t.demandas.responsavelId,
      nome: resp.nome,
      atrasadas: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} < ${hoje})`,
      semana: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} >= ${hoje} AND ${t.demandas.prazoLegal} <= ${em7})`,
      entreguesMes: sql<number>`SUM(${t.demandas.status} = 'entregue' AND ${mesBaixa})`,
    })
    .from(t.demandas)
    .leftJoin(resp, eq(resp.id, t.demandas.responsavelId))
    .where(and(...base))
    .groupBy(t.demandas.responsavelId, resp.nome)
    .orderBy(asc(resp.nome));

  const porDepartamento = await db
    .select({
      id: t.departamentos.id,
      nome: t.departamentos.nome,
      atrasadas: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} < ${hoje})`,
      semana: sql<number>`SUM(${t.demandas.status} = 'pendente' AND ${t.demandas.prazoLegal} >= ${hoje} AND ${t.demandas.prazoLegal} <= ${em7})`,
      entreguesMes: sql<number>`SUM(${t.demandas.status} = 'entregue' AND ${mesBaixa})`,
    })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .where(and(...base))
    .groupBy(t.departamentos.id, t.departamentos.nome)
    .orderBy(asc(t.departamentos.nome));

  const linha = <T extends { atrasadas: unknown; semana: unknown; entreguesMes: unknown }>(r: T) => ({
    ...r,
    atrasadas: num(r.atrasadas),
    semana: num(r.semana),
    entreguesMes: num(r.entreguesMes),
  });
  return {
    contadores: {
      atrasadas: num(c?.atrasadas),
      venceHoje: num(c?.venceHoje),
      tecnicoVencido: num(c?.tecnicoVencido),
      proximos7: num(c?.proximos7),
      entreguesMes: num(c?.entreguesMes),
      dispensadasMes: num(c?.dispensadasMes),
    },
    porResponsavel: porResponsavel.map(linha),
    porDepartamento: porDepartamento.map(linha),
  };
}

/** Demandas pendentes com prazo técnico na semana, para o planejamento. */
export async function planejamentoSemanal(s: Sessao, inicio: string, fim: string) {
  const resp = alias(t.usuarios, "resp");
  return db
    .select({
      id: t.demandas.id,
      prazoTecnico: t.demandas.prazoTecnico,
      prazoLegal: t.demandas.prazoLegal,
      competencia: t.demandas.competencia,
      obrigacao: t.obrigacoes.nome,
      competenciaRef: t.obrigacoes.competenciaRef,
      empresa: t.empresas.razaoSocial,
      codigoInterno: t.empresas.codigoInterno,
      responsavel: resp.nome,
      tempoPrevistoMin: t.obrigacoes.tempoPrevistoMin,
    })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .leftJoin(resp, eq(resp.id, t.demandas.responsavelId))
    .where(
      and(
        eq(t.demandas.escritorioId, s.escritorioId),
        condVisibilidade(s),
        inArray(t.demandas.status, ["pendente", "justificada"]),
        sql`${t.demandas.prazoTecnico} BETWEEN ${inicio} AND ${fim}`,
      ),
    )
    .orderBy(asc(resp.nome), asc(t.demandas.prazoTecnico), asc(t.obrigacoes.nome));
}
