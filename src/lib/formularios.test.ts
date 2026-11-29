import { test } from "node:test";
import assert from "node:assert/strict";
import { limparCampos, respostasEmTexto, validarRespostas } from "./formularios";

test("limparCampos normaliza e descarta campos inválidos", () => {
  const c = limparCampos([
    { rotulo: " Nome do funcionário ", tipo: "texto", obrigatorio: true },
    { rotulo: "", tipo: "texto" },
    { rotulo: "Cargo", tipo: "opcoes", opcoes: "Auxiliar\nAnalista\nAuxiliar\n" },
    { rotulo: "Sem opções", tipo: "opcoes", opcoes: "" },
    { rotulo: "Tipo estranho", tipo: "hack" },
  ]);
  assert.equal(c.length, 3);
  assert.deepEqual(c[1].opcoes, ["Auxiliar", "Analista"]);
  assert.equal(c[2].tipo, "texto");
  assert.deepEqual(limparCampos("nada"), []);
});

test("validarRespostas aponta obrigatórios e formatos", () => {
  const campos = limparCampos([
    { rotulo: "Nome", tipo: "texto", obrigatorio: true },
    { rotulo: "Admissão", tipo: "data", obrigatorio: true },
    { rotulo: "Salário", tipo: "numero", obrigatorio: false },
    { rotulo: "Cargo", tipo: "opcoes", opcoes: ["Auxiliar", "Analista"], obrigatorio: true },
    { rotulo: "Vale-transporte", tipo: "sim_nao", obrigatorio: true },
  ]);
  const ruim = validarRespostas(campos, (i) => ["", "32/13/2026", "abc", "Gerente", "talvez"][i]);
  assert.deepEqual(Object.keys(ruim.erros).sort(), ["campo_0", "campo_1", "campo_2", "campo_3", "campo_4"]);
  const bom = validarRespostas(campos, (i) => ["Maria", "2026-12-01", "2.500,00", "Analista", "Sim"][i]);
  assert.deepEqual(bom.erros, {});
  assert.equal(bom.respostas[1].valor, "01/12/2026");
  assert.match(respostasEmTexto(bom.respostas), /Cargo: Analista/);
});

import { calcularNps } from "./nps";
test("NPS = promotores − detratores", () => {
  assert.deepEqual(calcularNps([10, 9, 8, 7, 6, 0]), { respostas: 6, promotores: 2, neutros: 2, detratores: 2, nps: 0 });
  assert.equal(calcularNps([10, 10, 9, 5]).nps, 50);
  assert.equal(calcularNps([]).nps, null);
});
