import { test } from "node:test";
import assert from "node:assert/strict";
import { identificarTemplate, lerCpfs, lerPeriodo, montarCaminho, normalizar } from "./robo-templates";

const tpl = (id: number, descricao: string, prioridade: number, todas: string[], alguma: string[] = [], nenhuma: string[] = []) => ({ id, descricao, categoria: "X", prioridade, regras: { todas, alguma, nenhuma } });

test("identifica template por termos, sem acento e com prioridade", () => {
  const ts = [
    tpl(1, "Balancete", 10, ["BALANCETE"], [], ["VERIFICACAO"]),
    tpl(2, "Balancete de verificação", 10, ["BALANCETE", "VERIFICAÇÃO"]),
    tpl(3, "Balanço patrimonial", 10, ["BALANÇO PATRIMONIAL"]),
    tpl(4, "DAS", 20, ["Simples Nacional"], ["Documento de Arrecadação", "DAS"]),
  ];
  const bal = "Empresa: X\nC.N.P.J.: 11.222.333/0001-81\nPeríodo: 01/04/2019 - 30/06/2019\nBALANCETE\nCódigo Classificação";
  assert.equal(identificarTemplate(bal, ts)?.id, 1);
  assert.equal(identificarTemplate("Balancete de Verificacao\nperiodo", ts)?.id, 2);
  assert.equal(identificarTemplate("BALANÇO\nPATRIMONIAL", ts)?.id, 3);
  assert.equal(identificarTemplate("Documento de Arrecadação do Simples Nacional", ts)?.id, 4);
  assert.equal(identificarTemplate("Nota fiscal", ts), null);
  assert.equal(normalizar("Ação  não"), "ACAO NAO");
});

test("competência por período e CPF válido", () => {
  assert.equal(lerPeriodo("Período: 01/04/2019 - 30/06/2019"), "2019-06-01");
  assert.equal(lerPeriodo("Competência: 05/2026"), "2026-05-01");
  assert.equal(lerPeriodo("nada aqui"), null);
  assert.deepEqual(lerCpfs("CPF 529.982.247-25 e 111.111.111-11"), ["52998224725"]);
});

test("monta o caminho da cópia local", () => {
  const v = { empresa: "ACME: Ltda.", departamento: "Contábil", tipo: "BALANCETE", competencia: "2019-06-01", nome: "balancete jun?.pdf" };
  assert.equal(montarCaminho("", v), "ACME Ltda/Contábil/BALANCETE/2019/06/balancete jun.pdf");
  assert.equal(montarCaminho("[Empresa]\\[DocCompAno]", v), "ACME Ltda/2019/balancete jun.pdf");
  assert.equal(montarCaminho("../[DocTipo]/[DocNome]", { ...v, competencia: null }), "BALANCETE/balancete jun.pdf");
});
