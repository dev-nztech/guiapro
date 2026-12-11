import { test } from "node:test";
import assert from "node:assert/strict";
import { acharPorNome, agruparAvisos, COLUNAS_MODELO, lerData, lerLinhaEmpresa, lerLista, lerSimNao, lerValorCentavos, mapearCabecalho, MOTIVO_INATIVA_IMPORTACAO, normalizarCabecalho } from "./importar-empresas";
import { decodificarCsv, lerCsv } from "./csv";

const DEPTOS = ["Apoio Administrativo", "Gestão Fiscal", "Gente & Cultura"];
const cabecalho = [...COLUNAS_MODELO, ...DEPTOS];

function linha(valores: Partial<Record<(typeof COLUNAS_MODELO)[number], string>>): string[] {
  return COLUNAS_MODELO.map((c) => valores[c] ?? "");
}

test("normaliza cabeçalhos", () => {
  assert.equal(normalizarCabecalho("Dt.Insc. Municipal"), "dt_insc_municipal");
  assert.equal(normalizarCabecalho(" Razão social "), "razao_social");
  assert.equal(normalizarCabecalho("Ativa?"), "ativa");
  assert.equal(normalizarCabecalho("Gente & Cultura"), "gente_cultura");
});

test("cabeçalho do modelo: todos os campos achados e departamentos como extras", () => {
  const { ix, extras } = mapearCabecalho(cabecalho);
  for (const [campo, i] of Object.entries(ix)) if (campo !== "ibge") assert.ok(i >= 0, `campo ${campo} não achado`);
  assert.equal(ix.ibge, -1);
  assert.equal(ix.codigo, 1);
  assert.equal(ix.fone, 3);
  assert.equal(ix.contatoTelefone, COLUNAS_MODELO.indexOf("Telefone do Contato"));
  assert.deepEqual(extras.map((e) => e.nome), DEPTOS);
});

test("cabeçalho da planilha antiga continua valendo", () => {
  const { ix, extras } = mapearCabecalho(["cnpj", "razao_social", "nome_fantasia", "codigo", "cidade", "uf", "ibge", "regime", "grupo"]);
  assert.deepEqual([ix.cnpj, ix.razao, ix.fantasia, ix.codigo, ix.cidade, ix.uf, ix.ibge, ix.regime, ix.grupo], [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(extras, []);
});

test("datas", () => {
  assert.equal(lerData("31/12/2024"), "2024-12-31");
  assert.equal(lerData("1/2/24"), "2024-02-01");
  assert.equal(lerData("05/03/99"), "1999-03-05");
  assert.equal(lerData("2024-02-29"), "2024-02-29");
  assert.equal(lerData("15/06/2020 00:00:00"), "2020-06-15");
  assert.equal(lerData(""), null);
  assert.equal(lerData("31/02/2024"), false);
  assert.equal(lerData("ontem"), false);
});

test("sim/não, valores e listas", () => {
  assert.equal(lerSimNao("Sim"), true);
  assert.equal(lerSimNao("NÃO"), false);
  assert.equal(lerSimNao("x"), true);
  assert.equal(lerSimNao(""), null);
  assert.equal(lerSimNao("talvez"), undefined);
  assert.equal(lerValorCentavos("R$ 1.234,56"), 123456);
  assert.equal(lerValorCentavos("1234.5"), 123450);
  assert.equal(lerValorCentavos("1.500"), 150000);
  assert.equal(lerValorCentavos("850"), 85000);
  assert.equal(lerValorCentavos(""), null);
  assert.equal(lerValorCentavos("abc"), undefined);
  assert.deepEqual(lerLista("Fiscal, Contábil; DP | Fiscal"), ["Fiscal", "Contábil", "DP"]);
});

test("linha completa vira empresa com contato", () => {
  const { ix } = mapearCabecalho(cabecalho);
  const r = lerLinhaEmpresa(
    linha({
      "Razão social": "EMPRESA EXEMPLO LTDA", ID: "101", CNPJ: "12.345.678/0001-90", Fone: "(14) 3333-4444", Regime: "Simples Nacional",
      "Nome fantasia": "Exemplo", NIRE: "35212345678", "Insc. Municipal": "12345", "Dt.Insc. Municipal": "10/01/2015",
      Endereço: "Rua das Flores", Número: "100", Complemento: "Sala 2", CEP: "17010-000", Bairro: "Centro", Cidade: "Bauru", UF: "sp",
      "Data de abertura": "05/01/2015", "Cli. desde": "01/02/2020", "Cli. até": "", "Ativa?": "Sim", Honorários: "R$ 1.500,00",
      "Website da empresa": "www.exemplo.com.br", "Apelido e-contínuo": "EXEMPLO", "Grupo de Empresas": "Grupo A",
      "Nome do Contato": "Maria Silva", "Cargo do Contato": "Sócia", "Telefone do Contato": "(14) 99999-0000",
      "Email do Contato": "Maria@Exemplo.com.br", "Departamentos do Contato": "Gestão Fiscal, Financeiro",
      "Inscrições Estaduais": "123.456.789.110", "Empresa Isenta": "Não", "Outros identificadores": "CNO 123456",
      "Comentários e anotações gerais": "Cliente antigo", Tags: "VIP, Lucro baixo",
    }),
    ix,
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.avisos, []);
  const e = r.empresa;
  assert.equal(e.cnpjCpf, "12345678000190");
  assert.equal(e.codigoInterno, 101);
  assert.equal(e.uf, "SP");
  assert.equal(e.cep, "17010000");
  assert.equal(e.dataInscricaoMunicipal, "2015-01-10");
  assert.equal(e.clienteDesde, "2020-02-01");
  assert.equal(e.clienteAte, null);
  assert.equal(e.honorarioCentavos, 150000);
  assert.equal(e.ativa, true);
  assert.equal(e.motivoInativacao, null);
  assert.equal(e.inscricaoEstadual, "123.456.789.110");
  assert.equal(e.ceiCno, "CNO 123456");
  assert.equal(e.apelido, "EXEMPLO");
  assert.equal(e.grupo, "Grupo A");
  assert.deepEqual(e.tags, ["VIP", "Lucro baixo"]);
  assert.deepEqual(e.contato, { nome: "Maria Silva", cargo: "Sócia", telefone: "(14) 99999-0000", email: "maria@exemplo.com.br", departamentos: ["Gestão Fiscal", "Financeiro"] });
});

test("mínimo: só CNPJ e razão social", () => {
  const { ix } = mapearCabecalho(cabecalho);
  const r = lerLinhaEmpresa(linha({ "Razão social": "FULANO", CNPJ: "123.456.789-09" }), ix);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.empresa.nomeFantasia, "FULANO");
  assert.equal(r.empresa.grupo, "Geral");
  assert.equal(r.empresa.ativa, true);
  assert.equal(r.empresa.contato, null);
  assert.equal(r.empresa.honorarioCentavos, null);
});

test("erros que impedem a linha", () => {
  const { ix } = mapearCabecalho(cabecalho);
  assert.deepEqual(lerLinhaEmpresa(linha({ "Razão social": "X LTDA", CNPJ: "123" }), ix), { ok: false, erro: 'documento "123" inválido' });
  assert.deepEqual(lerLinhaEmpresa(linha({ "Razão social": "X LTDA" }), ix), { ok: false, erro: "sem CNPJ/CPF" });
  assert.deepEqual(lerLinhaEmpresa(linha({ CNPJ: "12345678000190" }), ix), { ok: false, erro: "razão social vazia" });
});

test("avisos: inativa, isenta, valores inválidos e textos longos para as observações", () => {
  const { ix } = mapearCabecalho(cabecalho);
  const longo = "CEI 12.345.67890/12, CNO 98.765.43210/98, CAEPF 123";
  const r = lerLinhaEmpresa(
    linha({
      "Razão social": "X LTDA", CNPJ: "12345678000190", "Ativa?": "Não", "Empresa Isenta": "Sim", "Inscrições Estaduais": "123",
      "Outros identificadores": longo, "Comentários e anotações gerais": "Obs", "Data de abertura": "32/01/2020", Honorários: "abc",
      ID: "A12", CEP: "123", UF: "São Paulo", "Email do Contato": "sem-arroba", "Nome do Contato": "João",
    }),
    ix,
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  const e = r.empresa;
  assert.equal(e.ativa, false);
  assert.equal(e.motivoInativacao, MOTIVO_INATIVA_IMPORTACAO);
  assert.equal(e.ieIsenta, true);
  assert.equal(e.inscricaoEstadual, null);
  assert.equal(e.ceiCno, null);
  assert.equal(e.observacoes, `Obs\n\nOutros identificadores: ${longo}`);
  assert.equal(e.dataAbertura, null);
  assert.equal(e.honorarioCentavos, null);
  assert.equal(e.codigoInterno, null);
  assert.equal(e.cep, null);
  assert.equal(e.uf, null);
  assert.deepEqual(e.contato, { nome: "João", cargo: null, telefone: null, email: null, departamentos: [] });
  assert.equal(r.avisos.length, 7);
});

test("contato sem nome usa o e-mail", () => {
  const { ix } = mapearCabecalho(cabecalho);
  const r = lerLinhaEmpresa(linha({ "Razão social": "X LTDA", CNPJ: "12345678000190", "Email do Contato": "fin@x.com" }), ix);
  assert.ok(r.ok && r.empresa.contato?.nome === "fin@x.com");
});

test("CSV do Excel em Windows-1252 é lido com acentos", () => {
  const bytes = Uint8Array.from([...Buffer.from("Raz", "latin1"), 0xe3, ...Buffer.from("o social;CNPJ\r\nA;1", "latin1")]);
  const [cab] = lerCsv(decodificarCsv(bytes));
  assert.equal(cab[0], "Razão social");
  assert.equal(decodificarCsv(new TextEncoder().encode("Razão")), "Razão");
});

test("coluna Cadastro do Acessórias é ignorada e extras sabem se estão depois de Tags", () => {
  const { extras } = mapearCabecalho(["Razão social", "CNPJ", "Cadastro", "Coluna X", "Tags", "Apoio Jurídico"]);
  assert.deepEqual(extras, [
    { i: 3, nome: "Coluna X", depoisDeTags: false },
    { i: 5, nome: "Apoio Jurídico", depoisDeTags: true },
  ]);
});

test("acharPorNome: igual, prefixo do nome composto do Acessórias, ambíguo e não achado", () => {
  const regimes = [
    { id: 1, nome: "Simples Nacional" },
    { id: 2, nome: "Lucro Presumido" },
    { id: 3, nome: "Lucro Real" },
    { id: 4, nome: "Lucro" },
  ];
  assert.equal(acharPorNome("lucro presumido", regimes)?.id, 2);
  assert.equal(acharPorNome("Lucro Presumido - S  Inscrição Estadual - MATRIZ", regimes)?.id, 2);
  assert.equal(acharPorNome("Lucro Real - FILIAL", regimes)?.id, 3);
  assert.equal(acharPorNome("Lucro Arbitrado", regimes)?.id, 4);
  assert.equal(acharPorNome("Lucros", regimes), undefined);
  assert.equal(acharPorNome("MEI", regimes), undefined);
  assert.equal(acharPorNome("", regimes), undefined);
  assert.equal(acharPorNome("Fiscal", [{ id: 1, nome: "Fiscal" }, { id: 2, nome: "fiscal" }]), null);
});

test("agruparAvisos junta o mesmo aviso de várias linhas", () => {
  const r = agruparAvisos(
    [
      { linha: null, texto: "Coluna X ignorada" },
      ...[2, 3, 4].map((linha) => ({ linha, texto: 'responsável "Elaine" não encontrado' })),
      { linha: 9, texto: "data inválida" },
      ...Array.from({ length: 12 }, (_, k) => ({ linha: k + 10, texto: "sem regime" })),
    ],
    10,
  );
  assert.deepEqual(r, [
    "Coluna X ignorada",
    'responsável "Elaine" não encontrado (linhas 2, 3, 4)',
    "data inválida (linha 9)",
    "sem regime (linhas 10, 11, 12, 13, 14, 15, 16, 17, 18, 19 e mais 2)",
  ]);
});
