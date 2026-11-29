import { test } from "node:test";
import assert from "node:assert/strict";
import { custoPorMinuto, diasUteisDoMes, horas, margem, ocupacao } from "./apla";

test("dias úteis de novembro/2026 sem e com feriados", () => {
  assert.equal(diasUteisDoMes(2026, 11, new Set()), 21);
  assert.equal(diasUteisDoMes(2026, 11, new Set(["2026-11-02", "2026-11-20"])), 19);
});

test("custo por minuto e ocupação", () => {
  assert.equal(custoPorMinuto(480000, 9600), 50);
  assert.equal(custoPorMinuto(null, 9600), null);
  assert.equal(ocupacao(4800, 9600), 0.5);
});

test("margem", () => {
  assert.deepEqual(margem(150000, 30000), { valor: 120000, percentual: 0.8 });
  assert.deepEqual(margem(null, 100), { valor: null, percentual: null });
});

test("horas", () => {
  assert.equal(horas(125), "2h05");
});
