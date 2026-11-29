// Rodar: npm test   (usa o test runner nativo do Node via tsx)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calcularPrazoLegal,
  calcularPrazoTecnico,
  calcularCompetencia,
  calcularDemanda,
  ehDiaUtil,
  estaAtrasada,
  type RegraMes,
  type RegraObrigacao,
} from "./prazos";

const semFeriado = new Set<string>();
// Feriados nacionais 2026 usados nos testes
const feriados2026 = new Set([
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-04-03", "2026-04-21",
  "2026-05-01", "2026-06-04", "2026-09-07", "2026-10-12", "2026-11-02",
  "2026-11-15", "2026-11-20", "2026-12-25",
]);

const base = (over: Partial<RegraObrigacao> = {}): RegraObrigacao => ({
  sabadoUtil: false,
  feriados: feriados2026,
  diaNaoUtil: "antecipar",
  lembrarDiasAntes: 0,
  tipoDiasAntes: "uteis",
  ...over,
});

test("domingo e sábado não são úteis; sábado útil quando configurado", () => {
  assert.equal(ehDiaUtil("2026-11-29", { sabadoUtil: false, feriados: semFeriado }), false); // domingo
  assert.equal(ehDiaUtil("2026-11-28", { sabadoUtil: false, feriados: semFeriado }), false); // sábado
  assert.equal(ehDiaUtil("2026-11-28", { sabadoUtil: true, feriados: semFeriado }), true);
  assert.equal(ehDiaUtil("2026-11-20", base()), false); // Consciência Negra
});

test("nao_tem não gera prazo", () => {
  assert.equal(calcularPrazoLegal(2026, 3, { tipo: "nao_tem", dia: null }, base()), null);
});

test("5º dia útil pula fim de semana e feriado", () => {
  // Jan/2026: 1 (qui) feriado, 2 sex, 5 seg, 6 ter, 7 qua, 8 qui → 5º útil = 08/01
  assert.equal(calcularPrazoLegal(2026, 1, { tipo: "dia_util", dia: 5 }, base()), "2026-01-08");
  // Fev/2026 com Carnaval 16-17: 2,3,4,5,6 → 5º = 06/02
  assert.equal(calcularPrazoLegal(2026, 2, { tipo: "dia_util", dia: 5 }, base()), "2026-02-06");
});

test("dia útil maior que os úteis do mês cai no último dia útil", () => {
  // Fev/2026 tem 18 dias úteis (20 dias de semana − Carnaval)
  assert.equal(calcularPrazoLegal(2026, 2, { tipo: "dia_util", dia: 20 }, base()), "2026-02-27");
});

test("último dia útil", () => {
  assert.equal(calcularPrazoLegal(2026, 1, { tipo: "ultimo_dia_util", dia: null }, base()), "2026-01-30"); // 31 é sábado
  assert.equal(calcularPrazoLegal(2026, 5, { tipo: "ultimo_dia_util", dia: null }, base()), "2026-05-29"); // 31 domingo, 30 sábado
});

test("dia fixo em dia útil não muda", () => {
  assert.equal(calcularPrazoLegal(2026, 3, { tipo: "dia_fixo", dia: 20 }, base()), "2026-03-20");
});

test("dia fixo em fim de semana: antecipar, postergar, manter", () => {
  // 20/06/2026 é sábado
  const r = { tipo: "dia_fixo" as const, dia: 20 };
  assert.equal(calcularPrazoLegal(2026, 6, r, base({ diaNaoUtil: "antecipar" })), "2026-06-19");
  assert.equal(calcularPrazoLegal(2026, 6, r, base({ diaNaoUtil: "postergar" })), "2026-06-22");
  assert.equal(calcularPrazoLegal(2026, 6, r, base({ diaNaoUtil: "manter" })), "2026-06-20");
});

test("dia fixo em feriado antecipa por cima de fim de semana", () => {
  // 07/09/2026 segunda (feriado) → antecipa para sexta 04/09
  assert.equal(calcularPrazoLegal(2026, 9, { tipo: "dia_fixo", dia: 7 }, base()), "2026-09-04");
});

test("postergar em sábado e postergar cruzando a virada do ano", () => {
  // 26/12/2026 sábado → postergar para segunda 28/12
  assert.equal(calcularPrazoLegal(2026, 12, { tipo: "dia_fixo", dia: 26 }, base({ diaNaoUtil: "postergar" })), "2026-12-28");
  // 31/12/2027 é sexta: sem mudança; 31/12/2028 é domingo → postergar vai para 2029
  const f = new Set(["2029-01-01"]);
  assert.equal(
    calcularPrazoLegal(2028, 12, { tipo: "dia_fixo", dia: 31 }, { sabadoUtil: false, feriados: f, diaNaoUtil: "postergar" }),
    "2029-01-02",
  );
});

test("dia fixo 31 em mês de 30 dias usa o último dia do mês", () => {
  // 30/04/2026 quinta
  assert.equal(calcularPrazoLegal(2026, 4, { tipo: "dia_fixo", dia: 31 }, base()), "2026-04-30");
  // Fev/2026: dia 31 → 28/02 (sábado) → antecipa 27/02
  assert.equal(calcularPrazoLegal(2026, 2, { tipo: "dia_fixo", dia: 31 }, base()), "2026-02-27");
});

test("prazo técnico em dias úteis e corridos", () => {
  // legal 20/11/2026 é feriado, mas o técnico parte de um legal já calculado: usa 23/11 (seg)
  assert.equal(calcularPrazoTecnico("2026-11-23", base({ lembrarDiasAntes: 2, tipoDiasAntes: "uteis" })), "2026-11-18");
  assert.equal(calcularPrazoTecnico("2026-11-23", base({ lembrarDiasAntes: 2, tipoDiasAntes: "corridos" })), "2026-11-21");
  assert.equal(calcularPrazoTecnico("2026-11-23", base({ lembrarDiasAntes: 0 })), "2026-11-23");
});

test("competência", () => {
  assert.equal(calcularCompetencia(2026, 1, "mes_anterior"), "2025-12-01");
  assert.equal(calcularCompetencia(2026, 3, "3_meses_antes"), "2025-12-01");
  assert.equal(calcularCompetencia(2026, 12, "mes_seguinte"), "2027-01-01");
  assert.equal(calcularCompetencia(2026, 7, "mes_atual"), "2026-07-01");
  assert.equal(calcularCompetencia(2026, 5, "ano_anterior"), "2025-01-01");
  assert.equal(calcularCompetencia(2026, 5, "ano_atual"), "2026-01-01");
});

test("demanda completa: DARF com vencimento dia 20, competência mês anterior, lembrar 3 dias úteis", () => {
  const d = calcularDemanda(2026, 6, { tipo: "dia_fixo", dia: 20 }, base({ lembrarDiasAntes: 3 }), "mes_anterior");
  assert.deepEqual(d, { competencia: "2026-05-01", prazoLegal: "2026-06-19", prazoTecnico: "2026-06-16" });
});

test("atrasada é derivada", () => {
  assert.equal(estaAtrasada("pendente", "2026-11-26", "2026-11-27"), true);
  assert.equal(estaAtrasada("pendente", "2026-11-27", "2026-11-27"), false);
  assert.equal(estaAtrasada("entregue", "2026-01-01", "2026-11-27"), false);
});

test("obrigação anual: só gera no mês configurado, competência do ano anterior", () => {
  const regras: RegraMes[] = Array.from({ length: 12 }, (_, i) => (i === 4 ? { tipo: "ultimo_dia_util", dia: null } : { tipo: "nao_tem", dia: null }));
  const op = { sabadoUtil: false, feriados: new Set<string>(), diaNaoUtil: "antecipar" as const, lembrarDiasAntes: 5, tipoDiasAntes: "uteis" as const };
  const geradas = regras.map((r, i) => calcularDemanda(2026, i + 1, r, op, "ano_anterior")).filter(Boolean);
  assert.equal(geradas.length, 1);
  assert.equal(geradas[0]!.competencia, "2025-01-01");
  assert.equal(geradas[0]!.prazoLegal, "2026-05-29");
});
