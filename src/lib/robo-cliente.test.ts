import { test } from "node:test";
import assert from "node:assert/strict";
import { codigosDepoisDoRotulo, decidirCliente, docsDepoisDoRotulo, documentosNoTexto, normalizarCodigo, type CadastroClientes } from "./robo-cliente";

// CNPJs/CPFs válidos de teste
const EMISSOR = "11444777000161"; // concessionária
const ACME = "11222333000181";
const CPF_JOAO = "52998224725";
const CPF_MARIA = "11144477735";

const cad: CadastroClientes = {
  porDoc: new Map([[ACME, [1]], [CPF_JOAO, [2]], [CPF_MARIA, [3]]]),
  porCodigo: new Map([["123456", [2]], ["999", [4, 5]]]),
};

const conta = `CPFL PAULISTA  CNPJ 11.444.777/0001-61
CONTA DE ENERGIA ELÉTRICA
Cliente: JOAO DA SILVA   CPF: 529.982.247-25
Nº da Instalação: 0000123456
Data de emissão: 05/11/2026`;

test("acha CNPJ e CPF do texto", () => {
  assert.deepEqual(documentosNoTexto(conta), [EMISSOR, CPF_JOAO]);
  assert.deepEqual(docsDepoisDoRotulo(conta, "CPF"), [CPF_JOAO]);
  assert.deepEqual(codigosDepoisDoRotulo(conta, "N da instalação"), ["123456"]);
  assert.equal(normalizarCodigo("00.123-456"), "123456");
});

test("automático: só aceita quando há exatamente um cliente", () => {
  const auto = { modo: "automatico" as const, rotulo: null, ignorar: [] };
  assert.deepEqual(decidirCliente(auto, conta, cad).empresaId, 2);
  const doisClientes = `${conta}\nRESPONSÁVEL: CPF 111.444.777-35`;
  const r = decidirCliente(auto, doisClientes, cad);
  assert.equal(r.situacao, "ambiguo");
  assert.equal(r.empresaId, null);
  assert.deepEqual(r.candidatos.sort(), [2, 3]);
  assert.equal(decidirCliente(auto, "sem documento nenhum", cad).situacao, "nao_encontrado");
});

test("automático: emissor cadastrado como cliente vira ambíguo, a menos que seja ignorado", () => {
  const comEmissor: CadastroClientes = { ...cad, porDoc: new Map([...cad.porDoc, [EMISSOR, [9]]]) };
  assert.equal(decidirCliente({ modo: "automatico", rotulo: null, ignorar: [] }, conta, comEmissor).situacao, "ambiguo");
  assert.equal(decidirCliente({ modo: "automatico", rotulo: null, ignorar: ["11.444.777/0001-61"] }, conta, comEmissor).empresaId, 2);
});

test("rótulo: usa o CNPJ/CPF depois do rótulo e recusa se outro cliente aparecer", () => {
  const regra = { modo: "rotulo" as const, rotulo: "Cliente", ignorar: [] };
  assert.equal(decidirCliente(regra, conta, cad).empresaId, 2);
  assert.equal(decidirCliente({ ...regra, rotulo: "Tomador" }, conta, cad).situacao, "nao_encontrado");
  const comOutro = `${conta}\nAvalista: 111.444.777-35`;
  assert.equal(decidirCliente(regra, comOutro, cad).situacao, "ambiguo");
});

test("código: liga pelo código cadastrado; código de dois clientes é ambíguo", () => {
  const regra = { modo: "codigo" as const, rotulo: "Instalação", ignorar: [] };
  assert.equal(decidirCliente(regra, conta, cad).empresaId, 2);
  assert.equal(decidirCliente(regra, "Instalação: 0999", cad).situacao, "ambiguo");
  assert.equal(decidirCliente(regra, "Instalação: 777777", cad).situacao, "nao_encontrado");
  // código bate com o João, mas o documento cita a Maria: não envia
  assert.equal(decidirCliente(regra, `${conta}\nCPF 111.444.777-35`, cad).situacao, "ambiguo");
  assert.equal(decidirCliente({ ...regra, rotulo: "" }, conta, cad).situacao, "nao_encontrado");
});
