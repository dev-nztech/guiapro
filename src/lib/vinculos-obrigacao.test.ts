import { test } from "node:test";
import assert from "node:assert/strict";
import { descreverCadastroObrigacao, descreverVinculosObrigacao } from "./vinculos-obrigacao";
import { idsDoFormulario } from "./exclusao";

test("obrigação sem movimento pode excluir; com demanda ou documento do robô, não", () => {
  assert.deepEqual(descreverVinculosObrigacao({}), []);
  assert.deepEqual(descreverVinculosObrigacao({ demandas: 1, roboDocumentos: 5 }), ["1 demanda", "5 documentos do e-Contínuo"]);
});

test("descreve o cadastro que sai junto", () => {
  assert.deepEqual(descreverCadastroObrigacao({ empresas: 0, regimes: 0, templates: 0 }), []);
  assert.deepEqual(descreverCadastroObrigacao({ empresas: 1, regimes: 2, templates: 1 }), ["marcada em 1 empresa", "ligada a 2 regimes", "ligada a 1 template do e-Contínuo"]);
});

test("ids do formulário: só inteiros positivos, sem repetição", () => {
  assert.deepEqual(idsDoFormulario(["3", "3", "x", "-1", "0", "2.5", "7"]), [3, 7]);
});
