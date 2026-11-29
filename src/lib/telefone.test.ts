import { test } from "node:test";
import assert from "node:assert/strict";
import { formatarTelefone, normalizarTelefone } from "./telefone";

test("normaliza celulares e fixos brasileiros", () => {
  assert.equal(normalizarTelefone("(14) 99999-1234"), "5514999991234");
  assert.equal(normalizarTelefone("+55 14 3222-1234"), "551432221234");
  assert.equal(normalizarTelefone("014 99999 1234"), "5514999991234");
  assert.equal(normalizarTelefone("5514999991234"), "5514999991234");
  assert.equal(normalizarTelefone("99999-1234"), null);
});

test("formata para exibir", () => {
  assert.equal(formatarTelefone("5514999991234"), "(14) 99999-1234");
  assert.equal(formatarTelefone("551432221234"), "(14) 3222-1234");
});
