import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COLUNAS_MODELO_OBRIGACOES,
  lerCompetencia,
  lerDiaNaoUtil,
  lerLinhaObrigacao,
  lerPrazoMes,
  mapearCabecalhoObrigacoes,
  partesDepartamento,
} from "./importar-obrigacoes";

// cabeçalho exatamente como no template do Acessórias (com os espaços no fim de alguns nomes)
const CAB = [
  "Nome da Obrigação ", "Mininome ", "Departamento e Responsável", "Entrega Janeiro", "Entrega Fevereiro", "Entrega Março",
  "Entrega Abril", "Entrega Maio", "Entrega Junho", "Entrega Julho", "Entrega Agosto", "Entrega Setembro", "Entrega Outubro",
  "Entrega Novembro", "Entrega Dezembro", "Lembrar responsável quantos dias antes?", "Tipo do dias antes",
  "Prazos fixos em dias não-úteis", "Sábado é útil?", "Competência", "Exigir Robô?", "Passível de multa?",
  "Alerta guia não lida? ", "Ativa? ",
];

test("cabeçalho do template mapeia todos os campos e os 12 meses", () => {
  const { ix, meses } = mapearCabecalhoObrigacoes(CAB);
  for (const c of ["nome", "mininome", "departamento", "lembrar", "tipoDias", "diaNaoUtil", "sabado", "competencia", "robo", "multa", "alerta", "ativa"] as const)
    assert.ok(ix[c] >= 0, c);
  assert.deepEqual(meses, Array.from({ length: 12 }, (_, i) => i + 3));
  assert.equal(mapearCabecalhoObrigacoes([...COLUNAS_MODELO_OBRIGACOES]).meses.every((i) => i >= 0), true);
});

test("prazo do mês nos formatos do Acessórias", () => {
  assert.deepEqual(lerPrazoMes(""), { tipo: "nao_tem", dia: null });
  assert.deepEqual(lerPrazoMes("Não tem"), { tipo: "nao_tem", dia: null });
  assert.deepEqual(lerPrazoMes("5º dia útil"), { tipo: "dia_util", dia: 5 });
  assert.deepEqual(lerPrazoMes("15o dia util"), { tipo: "dia_util", dia: 15 });
  assert.deepEqual(lerPrazoMes("3 DU"), { tipo: "dia_util", dia: 3 });
  assert.deepEqual(lerPrazoMes("Último dia útil"), { tipo: "ultimo_dia_util", dia: null });
  assert.deepEqual(lerPrazoMes("Todo dia 20"), { tipo: "dia_fixo", dia: 20 });
  assert.deepEqual(lerPrazoMes("Dia 05"), { tipo: "dia_fixo", dia: 5 });
  assert.deepEqual(lerPrazoMes("31"), { tipo: "dia_fixo", dia: 31 });
  assert.equal(lerPrazoMes("25º dia útil"), undefined);
  assert.equal(lerPrazoMes("dia 32"), undefined);
  assert.equal(lerPrazoMes("quando der"), undefined);
});

test("competência, dia não útil e departamento", () => {
  assert.equal(lerCompetencia("Mês anterior"), "mes_anterior");
  assert.equal(lerCompetencia("2 meses antes"), "2_meses_antes");
  assert.equal(lerCompetencia("Três meses antes"), "3_meses_antes");
  assert.equal(lerCompetencia("Ano corrente"), "ano_atual");
  assert.equal(lerCompetencia("Ano anterior"), "ano_anterior");
  assert.equal(lerCompetencia("Mesmo mês"), "mes_atual");
  assert.equal(lerCompetencia("Mês seguinte"), "mes_seguinte");
  assert.equal(lerCompetencia(""), null);
  assert.equal(lerCompetencia("trimestral"), undefined);
  assert.equal(lerDiaNaoUtil("Antecipar"), "antecipar");
  assert.equal(lerDiaNaoUtil("Postergar"), "postergar");
  assert.equal(lerDiaNaoUtil("Adiar para o próximo dia útil"), "postergar");
  assert.equal(lerDiaNaoUtil("Manter"), "manter");
  assert.equal(lerDiaNaoUtil("talvez"), undefined);
  assert.deepEqual(partesDepartamento("Gestão Fiscal - Fulano de Tal"), { completo: "Gestão Fiscal - Fulano de Tal", departamento: "Gestão Fiscal" });
  assert.equal(partesDepartamento("Fiscal (Fulano)").departamento, "Fiscal");
  assert.equal(partesDepartamento("Cert Digital - Procurações").departamento, "Cert Digital");
  assert.equal(partesDepartamento("Pessoal").departamento, "Pessoal");
});

test("linha completa", () => {
  const { ix, meses } = mapearCabecalhoObrigacoes(CAB);
  const l = ["DCTFWeb mensal", "DCTFWEB", "Pessoal - Fulano", "15º dia útil", "Todo dia 15", "Dia 15", "15", "15", "15", "15", "15", "15", "15", "15", "Último dia útil",
    "3", "Corridos", "Postergar", "Sim", "Mês anterior", "Não", "Sim", "Não", "Sim"];
  const r = lerLinhaObrigacao(l, ix, meses);
  assert.equal(r.ok, true);
  if (r.ok !== true) return;
  assert.deepEqual(r.avisos, []);
  const o = r.obrigacao;
  assert.equal(o.nome, "DCTFWeb mensal");
  assert.equal(o.mininome, "DCTFWEB");
  assert.equal(o.departamento, "Pessoal - Fulano");
  assert.deepEqual(o.prazos[0], { tipo: "dia_util", dia: 15 });
  assert.deepEqual(o.prazos[1], { tipo: "dia_fixo", dia: 15 });
  assert.deepEqual(o.prazos[11], { tipo: "ultimo_dia_util", dia: null });
  assert.equal(o.lembrarDiasAntes, 3);
  assert.equal(o.tipoDiasAntes, "corridos");
  assert.equal(o.diaNaoUtil, "postergar");
  assert.equal(o.sabadoUtil, true);
  assert.equal(o.competenciaRef, "mes_anterior");
  assert.equal(o.exigirRobo, false);
  assert.equal(o.passivelMulta, true);
  assert.equal(o.alertaGuiaNaoLida, false);
  assert.equal(o.ativa, true);
});

test("linha mínima, avisos, erros e rodapé", () => {
  const { ix, meses } = mapearCabecalhoObrigacoes(CAB);
  const vazia = Array(CAB.length).fill("");
  const com = (vals: Record<number, string>) => vazia.map((x, i) => vals[i] ?? x);

  const min = lerLinhaObrigacao(com({ 0: "Uma obrigação com nome bem comprido demais para o mininome", 2: "Fiscal" }), ix, meses);
  assert.equal(min.ok, true);
  if (min.ok === true) {
    assert.equal(min.obrigacao.mininome.length, 30);
    assert.deepEqual(min.avisos, ["sem mininome: usado o começo do nome"]);
    assert.equal(min.obrigacao.alertaGuiaNaoLida, true);
    assert.equal(min.obrigacao.ativa, true);
    assert.ok(min.obrigacao.prazos.every((p) => p.tipo === "nao_tem"));
  }

  const uteis = lerLinhaObrigacao(com({ 0: "Y obrigação", 1: "Y", 2: "Fiscal", 16: "Úteis" }), ix, meses);
  assert.ok(uteis.ok === true && uteis.avisos.length === 0 && uteis.obrigacao.tipoDiasAntes === "uteis");

  const ruim = lerLinhaObrigacao(com({ 0: "X obrigação", 1: "X", 2: "Fiscal", 3: "quando der", 19: "trimestral", 22: "talvez" }), ix, meses);
  assert.equal(ruim.ok, true);
  if (ruim.ok === true) {
    assert.equal(ruim.avisos.length, 3);
    assert.equal(ruim.obrigacao.competenciaRef, "mes_anterior");
  }

  assert.deepEqual(lerLinhaObrigacao(com({ 0: "Obrigações listadas: 90" }), ix, meses), { ok: "pular" });
  assert.deepEqual(lerLinhaObrigacao(vazia, ix, meses), { ok: "pular" });
  assert.equal(lerLinhaObrigacao(com({ 1: "SEM" }), ix, meses).ok, false);
  assert.equal(lerLinhaObrigacao(com({ 0: "Sem depto" }), ix, meses).ok, false);
});
