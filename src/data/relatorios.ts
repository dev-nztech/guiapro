import "server-only";
import { and, asc, between, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";
import { condVisibilidade } from "./demandas";
import { custoPorMinuto, diasUteisDoMes, margem, ocupacao } from "@/lib/apla";
import { diasNoMes, isoDe } from "@/lib/prazos";

export interface FiltrosRel {
  de: string;
  ate: string;
  departamentoId?: number;
  responsavelId?: number;
  obrigacaoId?: number;
}

export function filtrosRel(sp: Record<string, string | string[] | undefined>, hoje: string): FiltrosRel {
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const data = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const [a, m] = hoje.split("-").map(Number);
  return {
    de: data(um("de")) ?? isoDe(a, m, 1),
    ate: data(um("ate")) ?? isoDe(a, m, diasNoMes(a, m)),
    departamentoId: Number(um("depto")) || undefined,
    responsavelId: Number(um("resp")) || undefined,
    obrigacaoId: Number(um("obrig")) || undefined,
  };
}

/** Métricas de pontualidade sobre as demandas com prazo legal no período. */
function metricas(hoje: string) {
  const dataEntrega = sql`DATE(CONVERT_TZ(${t.demandas.entregueEm}, '+00:00', '-03:00'))`;
  return {
    total: sql<number>`COUNT(*)`,
    noPrazo: sql<number>`SUM(${t.demandas.status} = 'entregue' AND ${dataEntrega} <= ${t.demandas.prazoLegal})`,
    comAtraso: sql<number>`SUM(${t.demandas.status} = 'entregue' AND ${dataEntrega} > ${t.demandas.prazoLegal})`,
    dispensadas: sql<number>`SUM(${t.demandas.status} = 'dispensada')`,
    vencidas: sql<number>`SUM(${t.demandas.status} IN ('pendente','justificada') AND ${t.demandas.prazoLegal} < ${hoje})`,
    abertas: sql<number>`SUM(${t.demandas.status} IN ('pendente','justificada') AND ${t.demandas.prazoLegal} >= ${hoje})`,
    tempoMin: sql<number>`SUM(CASE WHEN ${t.demandas.status} = 'entregue' THEN ${t.obrigacoes.tempoPrevistoMin} ELSE 0 END)`,
  };
}

function normalizar<T extends Record<string, unknown>>(r: T) {
  const n = (x: unknown) => Number(x ?? 0);
  const total = n(r.total);
  const noPrazo = n(r.noPrazo);
  const comAtraso = n(r.comAtraso);
  const feitas = noPrazo + comAtraso;
  return {
    ...r,
    total,
    noPrazo,
    comAtraso,
    dispensadas: n(r.dispensadas),
    vencidas: n(r.vencidas),
    abertas: n(r.abertas),
    tempoMin: n(r.tempoMin),
    pontualidade: feitas ? noPrazo / feitas : null,
  };
}

function base(s: Sessao, f: FiltrosRel): SQL | undefined {
  return and(
    eq(t.demandas.escritorioId, s.escritorioId),
    condVisibilidade(s),
    between(t.demandas.prazoLegal, f.de, f.ate),
    f.departamentoId ? eq(t.obrigacoes.departamentoId, f.departamentoId) : undefined,
    f.responsavelId ? eq(t.demandas.responsavelId, f.responsavelId) : undefined,
    f.obrigacaoId ? eq(t.demandas.obrigacaoId, f.obrigacaoId) : undefined,
  );
}

export async function insights(s: Sessao, f: FiltrosRel, hoje: string) {
  const m = metricas(hoje);
  const [geral] = await db.select(m).from(t.demandas).innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId)).where(base(s, f));
  const porObrigacao = await db
    .select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome, ...m })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(base(s, f))
    .groupBy(t.obrigacoes.id, t.obrigacoes.nome)
    .orderBy(asc(t.obrigacoes.nome));
  const porMes = await db
    .select({ mes: sql<string>`DATE_FORMAT(${t.demandas.prazoLegal}, '%Y-%m')`, ...m })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(base(s, f))
    .groupBy(sql`DATE_FORMAT(${t.demandas.prazoLegal}, '%Y-%m')`)
    .orderBy(sql`DATE_FORMAT(${t.demandas.prazoLegal}, '%Y-%m')`);
  return { geral: normalizar(geral ?? {}), porObrigacao: porObrigacao.map(normalizar), porMes: porMes.map(normalizar) };
}

export async function performanceAnalistas(s: Sessao, f: FiltrosRel, hoje: string) {
  const resp = alias(t.usuarios, "resp");
  const linhas = await db
    .select({ id: t.demandas.responsavelId, nome: resp.nome, ...metricas(hoje) })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .leftJoin(resp, eq(resp.id, t.demandas.responsavelId))
    .where(base(s, f))
    .groupBy(t.demandas.responsavelId, resp.nome)
    .orderBy(asc(resp.nome));
  // processos e atendimento no mesmo período (datas de conclusão, fuso de Brasília)
  const dia = (c: unknown) => sql`DATE(CONVERT_TZ(${c}, '+00:00', '-03:00'))`;
  const [passos, sols] = await Promise.all([
    db
      .select({ id: t.processoPassos.concluidoPor, n: sql<number>`COUNT(*)` })
      .from(t.processoPassos)
      .innerJoin(t.processos, eq(t.processos.id, t.processoPassos.processoId))
      .where(and(eq(t.processos.escritorioId, s.escritorioId), isNotNull(t.processoPassos.concluidoEm), sql`${dia(t.processoPassos.concluidoEm)} BETWEEN ${f.de} AND ${f.ate}`))
      .groupBy(t.processoPassos.concluidoPor),
    db
      .select({ id: t.solicitacoes.responsavelId, n: sql<number>`COUNT(*)`, media: sql<number | null>`AVG(${t.solicitacoes.avaliacao})` })
      .from(t.solicitacoes)
      .where(and(eq(t.solicitacoes.escritorioId, s.escritorioId), eq(t.solicitacoes.status, "finalizada"), sql`${dia(t.solicitacoes.finalizadaEm)} BETWEEN ${f.de} AND ${f.ate}`))
      .groupBy(t.solicitacoes.responsavelId),
  ]);
  return linhas.map((l) => {
    const r = normalizar(l);
    const so = sols.find((x) => x.id === l.id);
    return { ...r, passos: Number(passos.find((x) => x.id === l.id)?.n ?? 0), solicitacoes: Number(so?.n ?? 0), avaliacao: so?.media != null ? Number(so.media) : null };
  });
}

export async function performanceDepartamentos(s: Sessao, f: FiltrosRel, hoje: string) {
  const linhas = await db
    .select({ id: t.departamentos.id, nome: t.departamentos.nome, ...metricas(hoje) })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .where(base(s, f))
    .groupBy(t.departamentos.id, t.departamentos.nome)
    .orderBy(asc(t.departamentos.nome));
  return linhas.map(normalizar);
}

/** Matriz empresa × departamento com o responsável de cada um. */
export async function responsaveisPorDepartamento(s: Sessao) {
  const [deptos, empresas, resp] = await Promise.all([
    db.select({ id: t.departamentos.id, nome: t.departamentos.nome, padrao: t.usuarios.nome })
      .from(t.departamentos)
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.departamentos.responsavelPadraoId))
      .where(eq(t.departamentos.escritorioId, s.escritorioId))
      .orderBy(asc(t.departamentos.nome)),
    db.select({ id: t.empresas.id, nome: t.empresas.razaoSocial, codigo: t.empresas.codigoInterno })
      .from(t.empresas)
      .where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.ativa, true)))
      .orderBy(asc(t.empresas.razaoSocial)),
    db.select({ empresaId: t.empresaResponsaveis.empresaId, departamentoId: t.empresaResponsaveis.departamentoId, nome: t.usuarios.nome })
      .from(t.empresaResponsaveis)
      .innerJoin(t.usuarios, eq(t.usuarios.id, t.empresaResponsaveis.usuarioId))
      .innerJoin(t.empresas, eq(t.empresas.id, t.empresaResponsaveis.empresaId))
      .where(eq(t.empresas.escritorioId, s.escritorioId)),
  ]);
  const mapa = new Map(resp.map((r) => [`${r.empresaId}|${r.departamentoId}`, r.nome]));
  return {
    deptos,
    linhas: empresas.map((e) => ({ ...e, responsaveis: deptos.map((d) => ({ nome: mapa.get(`${e.id}|${d.id}`) ?? null, padrao: d.padrao })) })),
  };
}

export function emailsContatos(s: Sessao) {
  return db
    .select({ empresa: t.empresas.razaoSocial, codigo: t.empresas.codigoInterno, nome: t.contatos.nome, cargo: t.contatos.cargo, email: t.contatos.email, telefone: t.contatos.telefone, recebeGuias: t.contatos.recebeGuias, portal: t.contatos.portalAtivo })
    .from(t.contatos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.ativa, true)))
    .orderBy(asc(t.empresas.razaoSocial), asc(t.contatos.nome));
}

// ---------- APLA ----------

export async function apla(s: Sessao, ano: number, mes: number) {
  const ini = isoDe(ano, mes, 1);
  const fim = isoDe(ano, mes, diasNoMes(ano, mes));
  const fer = await db.select({ data: t.feriados.data }).from(t.feriados).where(and(eq(t.feriados.abrangencia, "nacional"), between(t.feriados.data, ini, fim)));
  const diasUteis = diasUteisDoMes(ano, mes, new Set(fer.map((x) => x.data)));
  const tempo = sql<number>`COALESCE(${t.empresaObrigacoes.tempoPrevistoMin}, ${t.obrigacoes.tempoPrevistoMin})`;

  const [usuarios, carga, empresas, cargaEmpresa] = await Promise.all([
    db.select({ id: t.usuarios.id, nome: t.usuarios.nome, custo: t.usuarios.custoMensalCentavos, minutosDia: t.usuarios.minutosUteisDia })
      .from(t.usuarios)
      .where(and(eq(t.usuarios.escritorioId, s.escritorioId), eq(t.usuarios.ativo, true)))
      .orderBy(asc(t.usuarios.nome)),
    db.select({ id: t.demandas.responsavelId, min: sql<number>`SUM(${tempo})`, n: sql<number>`COUNT(*)` })
      .from(t.demandas)
      .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
      .leftJoin(t.empresaObrigacoes, and(eq(t.empresaObrigacoes.empresaId, t.demandas.empresaId), eq(t.empresaObrigacoes.obrigacaoId, t.demandas.obrigacaoId)))
      .where(and(eq(t.demandas.escritorioId, s.escritorioId), between(t.demandas.prazoLegal, ini, fim), sql`${t.demandas.status} <> 'dispensada'`))
      .groupBy(t.demandas.responsavelId),
    db.select({ id: t.empresas.id, nome: t.empresas.razaoSocial, codigo: t.empresas.codigoInterno, honorario: t.empresas.honorarioCentavos })
      .from(t.empresas)
      .where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.ativa, true))),
    db.select({ empresaId: t.demandas.empresaId, responsavelId: t.demandas.responsavelId, min: sql<number>`SUM(${tempo})` })
      .from(t.demandas)
      .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
      .leftJoin(t.empresaObrigacoes, and(eq(t.empresaObrigacoes.empresaId, t.demandas.empresaId), eq(t.empresaObrigacoes.obrigacaoId, t.demandas.obrigacaoId)))
      .where(and(eq(t.demandas.escritorioId, s.escritorioId), between(t.demandas.prazoLegal, ini, fim), sql`${t.demandas.status} <> 'dispensada'`))
      .groupBy(t.demandas.empresaId, t.demandas.responsavelId),
  ]);

  const colaboradores = usuarios.map((u) => {
    const disponivel = u.minutosDia * diasUteis;
    const c = carga.find((x) => x.id === u.id);
    const previsto = Number(c?.min ?? 0);
    return { ...u, disponivel, previsto, demandas: Number(c?.n ?? 0), ocupacao: ocupacao(previsto, disponivel), custoMin: custoPorMinuto(u.custo, disponivel) };
  });
  const custoMinDe = new Map(colaboradores.map((c) => [c.id, c.custoMin]));

  const clientes = empresas
    .map((e) => {
      const partes = cargaEmpresa.filter((x) => x.empresaId === e.id);
      const minutos = partes.reduce((a, x) => a + Number(x.min ?? 0), 0);
      let custo = 0;
      let semCusto = 0;
      for (const p of partes) {
        const cm = p.responsavelId ? custoMinDe.get(p.responsavelId) : null;
        if (cm == null) semCusto += Number(p.min ?? 0);
        else custo += Number(p.min ?? 0) * cm;
      }
      const m = margem(e.honorario, Math.round(custo));
      return { ...e, minutos, custo: Math.round(custo), semCusto, margem: m.valor, margemPct: m.percentual };
    })
    .sort((a, b) => (a.margemPct ?? 9) - (b.margemPct ?? 9));

  const receita = empresas.reduce((a, e) => a + (e.honorario ?? 0), 0);
  const custoTotal = clientes.reduce((a, c) => a + c.custo, 0);
  const folha = colaboradores.reduce((a, c) => a + (c.custo ?? 0), 0);
  const disponivel = colaboradores.reduce((a, c) => a + c.disponivel, 0);
  const previsto = colaboradores.reduce((a, c) => a + c.previsto, 0);
  return {
    diasUteis,
    colaboradores,
    clientes,
    totais: {
      receita,
      folha,
      custoAlocado: custoTotal,
      margem: receita - custoTotal,
      ocupacao: ocupacao(previsto, disponivel),
      previsto,
      disponivel,
      semHonorario: empresas.filter((e) => e.honorario == null).length,
      semCusto: colaboradores.filter((c) => !c.custo).length,
    },
  };
}
