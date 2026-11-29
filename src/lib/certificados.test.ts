import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoDevido, diasAte, lerLimites, situacao } from "./certificados";

test("lerLimites ordena, remove repetidos e usa padrão", () => {
  assert.deepEqual(lerLimites("5, 30;15 30"), [30, 15, 5]);
  assert.deepEqual(lerLimites(""), [30, 15, 5]);
  assert.deepEqual(lerLimites("abc, 0, 900"), [30, 15, 5]);
  assert.deepEqual(lerLimites("60"), [60]);
});

test("diasAte conta dias corridos", () => {
  assert.equal(diasAte("2026-11-27", "2026-12-27"), 30);
  assert.equal(diasAte("2026-11-27", "2026-11-26"), -1);
  assert.equal(diasAte("2026-02-28", "2026-03-01"), 1);
});

test("situacao por faixa", () => {
  assert.equal(situacao(-1, false), "vencido");
  assert.equal(situacao(5, false), "critico");
  assert.equal(situacao(20, false), "atencao");
  assert.equal(situacao(31, false), "ok");
  assert.equal(situacao(-10, true), "renovado");
});

test("avisoDevido manda cada faixa uma vez só", () => {
  const L = [30, 15, 5];
  assert.equal(avisoDevido(40, L, null), null);
  assert.equal(avisoDevido(30, L, null), 30);
  assert.equal(avisoDevido(28, L, 30), null);
  assert.equal(avisoDevido(14, L, 30), 15);
  assert.equal(avisoDevido(3, L, 30), 5); // pulou a de 15: manda a mais urgente
  assert.equal(avisoDevido(3, L, 5), null);
  assert.equal(avisoDevido(-1, L, 5), 0);
  assert.equal(avisoDevido(-5, L, 0), null);
  assert.equal(avisoDevido(-5, L, null, true), null);
});
