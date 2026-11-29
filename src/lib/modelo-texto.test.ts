import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarModelo, modelosPadrao } from "./modelo-texto";

test("linha só com variável vazia some", () => {
  const r = aplicarModelo(modelosPadrao.guia.corpo, { obrigacao: "DAS", competencia: "Out/2026", vencimento: "", comentario: "" });
  assert.ok(!r.includes("Vencimento"));
  assert.ok(r.includes("Segue em anexo: DAS, competência Out/2026."));
  assert.ok(!/\n{3,}/.test(r));
});

test("preenche variáveis e mantém desconhecidas", () => {
  assert.equal(aplicarModelo("Oi {empresa} {xyz}", { empresa: "ACME" }), "Oi ACME {xyz}");
});

test("linha com texto fixo e variável vazia parcial fica", () => {
  assert.equal(aplicarModelo("{a} e {b}", { a: "X", b: "" }), "X e");
});
