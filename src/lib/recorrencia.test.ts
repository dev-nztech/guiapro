import { test } from "node:test";
import assert from "node:assert/strict";
import { ocorrenciasVencidas, proximaOcorrencia, somarMesesData, prazoDoPasso } from "./recorrencia";

test("soma meses respeitando fim de mês", () => {
  assert.equal(somarMesesData("2026-01-31", 1), "2026-02-28");
  assert.equal(somarMesesData("2024-01-31", 1), "2024-02-29");
  assert.equal(somarMesesData("2026-11-15", 2), "2027-01-15");
});

test("frequências", () => {
  assert.equal(proximaOcorrencia("2026-03-10", "trimestral"), "2026-06-10");
  assert.equal(proximaOcorrencia("2026-03-10", "anual"), "2027-03-10");
});

test("ocorrências vencidas até hoje", () => {
  const r = ocorrenciasVencidas("2026-09-05", "mensal", "2026-11-27");
  assert.deepEqual(r.datas, ["2026-09-05", "2026-10-05", "2026-11-05"]);
  assert.equal(r.novaProxima, "2026-12-05");
  assert.deepEqual(ocorrenciasVencidas("2026-12-05", "mensal", "2026-11-27").datas, []);
});

test("prazo do passo em dias corridos", () => {
  assert.equal(prazoDoPasso("2026-11-27", 5), "2026-12-02");
});
