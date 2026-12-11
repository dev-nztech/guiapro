import { test } from "node:test";
import assert from "node:assert/strict";
import { descreverVinculos, podeExcluirEmpresa } from "./vinculos-empresa";

test("sem vínculos pode excluir", () => {
  assert.deepEqual(descreverVinculos({}), []);
  assert.equal(podeExcluirEmpresa({ demandas: 0, processos: 0 }), true);
});

test("qualquer vínculo bloqueia e é descrito no singular/plural", () => {
  const v = { demandas: 3, processos: 1, whatsapp: 0, certificados: 2 };
  assert.equal(podeExcluirEmpresa(v), false);
  assert.deepEqual(descreverVinculos(v), ["3 demandas", "1 processo", "2 certificados digitais"]);
});
