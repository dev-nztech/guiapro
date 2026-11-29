// Geração mensal de demandas. Idempotente: o índice único (empresa, obrigação, competência)
// e o ON DUPLICATE KEY garantem que rodar de novo não duplica nada.
import { and, count, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { addDias, calcularDemanda, somaMeses, type RegraMes } from "./prazos";

export interface ResultadoGeracao {
  meses: string[];
  candidatas: number;
  inseridas: number;
}

/**
 * Gera as demandas dos meses da janela (mês atual + seguintes). Com `desde`, gera também
 * os meses anteriores a partir dele (geração retroativa, no máximo 24 meses para trás).
 */
export async function gerarDemandas(escritorioId: number, hojeIso: string, desde?: { ano: number; mes: number }): Promise<ResultadoGeracao> {
  const [cfg] = await db.select().from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  const janela = cfg?.janelaGeracaoMeses ?? 2;

  const [anoHoje, mesHoje] = hojeIso.split("-").map(Number);
  let atras = 0;
  if (desde) atras = Math.min(24, Math.max(0, (anoHoje - desde.ano) * 12 + (mesHoje - desde.mes)));
  const alvos = Array.from({ length: janela + atras }, (_, i) => somaMeses(anoHoje, mesHoje, i - atras));

  // empresa ativa × obrigação ativa vinculada
  const vinculos = await db
    .select({
      empresaId: t.empresas.id,
      uf: t.empresas.uf,
      municipioIbge: t.empresas.municipioIbge,
      aPartirDe: t.empresaObrigacoes.aPartirDe,
      dataUnica: t.empresaObrigacoes.dataUnica,
      obrigacao: t.obrigacoes,
    })
    .from(t.empresaObrigacoes)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaObrigacoes.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.empresaObrigacoes.obrigacaoId))
    .where(and(eq(t.empresas.escritorioId, escritorioId), eq(t.empresas.ativa, true), eq(t.obrigacoes.ativa, true)));

  if (!vinculos.length) return { meses: alvos.map((a) => `${a.ano}-${a.mes}`), candidatas: 0, inseridas: 0 };

  const obrigIds = [...new Set(vinculos.map((v) => v.obrigacao.id))];
  const empIds = [...new Set(vinculos.map((v) => v.empresaId))];

  const [prazos, resps, deptos] = await Promise.all([
    db.select().from(t.obrigacaoPrazos).where(inArray(t.obrigacaoPrazos.obrigacaoId, obrigIds)),
    db.select().from(t.empresaResponsaveis).where(inArray(t.empresaResponsaveis.empresaId, empIds)),
    db.select().from(t.departamentos).where(eq(t.departamentos.escritorioId, escritorioId)),
  ]);

  // feriados do período (com folga para postergar na virada do mês)
  const fimMes = somaMeses(alvos[alvos.length - 1].ano, alvos[alvos.length - 1].mes, 1);
  const fim = `${fimMes.ano}-${String(fimMes.mes).padStart(2, "0")}-15`;
  // inclui um mês antes para o prazo técnico que recua
  const antes = somaMeses(alvos[0].ano, alvos[0].mes, -1);
  const inicioFolga = `${antes.ano}-${String(antes.mes).padStart(2, "0")}-01`;
  const listaFeriados = await db
    .select()
    .from(t.feriados)
    .where(and(gte(t.feriados.data, inicioFolga), lte(t.feriados.data, fim)));

  const cacheFeriados = new Map<string, Set<string>>();
  function feriadosPara(uf: string | null, ibge: string | null): Set<string> {
    const chave = `${uf ?? ""}|${ibge ?? ""}`;
    let set = cacheFeriados.get(chave);
    if (!set) {
      set = new Set(
        listaFeriados
          .filter(
            (f) =>
              f.abrangencia === "nacional" ||
              (f.abrangencia === "estadual" && uf && f.uf === uf) ||
              (f.abrangencia === "municipal" && ibge && f.municipioIbge === ibge),
          )
          .map((f) => f.data),
      );
      cacheFeriados.set(chave, set);
    }
    return set;
  }

  const prazoMap = new Map<string, RegraMes>();
  for (const p of prazos) prazoMap.set(`${p.obrigacaoId}|${p.mes}`, { tipo: p.tipo, dia: p.dia });
  const respMap = new Map(resps.map((r) => [`${r.empresaId}|${r.departamentoId}`, r.usuarioId]));
  const padraoMap = new Map(deptos.map((d) => [d.id, d.responsavelPadraoId]));

  const linhas: (typeof t.demandas.$inferInsert)[] = [];
  const ultimoAlvo = alvos[alvos.length - 1];
  const fimJanela = `${ultimoAlvo.ano}-${String(ultimoAlvo.mes).padStart(2, "0")}-31`;
  for (const v of vinculos) {
    const o = v.obrigacao;
    // tarefa agendada com data própria: uma demanda só, nessa data (quando entra na janela)
    if (v.dataUnica) {
      if (v.dataUnica <= fimJanela) {
        const tecnico = o.lembrarDiasAntes ? addDias(v.dataUnica, -o.lembrarDiasAntes) : v.dataUnica;
        linhas.push({
          escritorioId,
          empresaId: v.empresaId,
          obrigacaoId: o.id,
          competencia: `${v.dataUnica.slice(0, 7)}-01`,
          prazoLegal: v.dataUnica,
          prazoTecnico: tecnico,
          responsavelId: respMap.get(`${v.empresaId}|${o.departamentoId}`) ?? padraoMap.get(o.departamentoId) ?? null,
        });
      }
      continue;
    }
    for (const { ano, mes } of alvos) {
      const regraMes = prazoMap.get(`${o.id}|${mes}`) ?? { tipo: "nao_tem", dia: null };
      const d = calcularDemanda(
        ano,
        mes,
        regraMes,
        {
          sabadoUtil: o.sabadoUtil,
          feriados: feriadosPara(v.uf, v.municipioIbge),
          diaNaoUtil: o.diaNaoUtil,
          lembrarDiasAntes: o.lembrarDiasAntes,
          tipoDiasAntes: o.tipoDiasAntes,
        },
        o.competenciaRef,
      );
      if (!d) continue;
      if (v.aPartirDe && d.prazoLegal < v.aPartirDe) continue;
      linhas.push({
        escritorioId,
        empresaId: v.empresaId,
        obrigacaoId: o.id,
        competencia: d.competencia,
        prazoLegal: d.prazoLegal,
        prazoTecnico: d.prazoTecnico,
        responsavelId: respMap.get(`${v.empresaId}|${o.departamentoId}`) ?? padraoMap.get(o.departamentoId) ?? null,
      });
    }
  }

  const contar = async () =>
    (await db.select({ n: count() }).from(t.demandas).where(eq(t.demandas.escritorioId, escritorioId)))[0].n;
  const antesDe = await contar();
  for (let i = 0; i < linhas.length; i += 500) {
    await db
      .insert(t.demandas)
      .values(linhas.slice(i, i + 500))
      .onDuplicateKeyUpdate({ set: { id: sql`id` } }); // não altera demandas que já existem
  }
  const inseridas = (await contar()) - antesDe;

  return { meses: alvos.map((a) => `${a.mes}/${a.ano}`), candidatas: linhas.length, inseridas };
}
