import { test } from "node:test";
import assert from "node:assert/strict";
import { aprenderComTextos, datasDoDocumento, escolherTemplate, lerDataDepoisDoRotulo, avaliarRegras, avaliarTemplates, identificarTemplate, lerCpfs, lerPeriodo, limparRegras, montarCaminho, normalizar, prepararTexto } from "./robo-templates";

const tpl = (id: number, descricao: string, prioridade: number, todas: string[], alguma: string[] = [], nenhuma: string[] = []) => ({ id, descricao, categoria: "X", prioridade, regras: limparRegras({ todas, alguma, nenhuma }) });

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

test("palavra inteira: ISS não casa com EMISSÃO; alternativas com |", () => {
  const iss = tpl(1, "ISS", 15, ["ISS|ISSQN|IMPOSTO SOBRE SERVICOS"], ["GUIA", "BOLETO", "DAM"]);
  const energia = "CONTA DE ENERGIA ELÉTRICA\nData de emissão: 05/11/2026\nTransmissão e distribuição\nBoleto bancário";
  assert.equal(identificarTemplate(energia, [iss]), null);
  assert.equal(identificarTemplate("Guia de recolhimento do ISSQN", [iss])?.id, 1);
  assert.equal(identificarTemplate("DAM - Imposto sobre Serviços", [iss])?.id, 1);
  const das = tpl(2, "DAS", 20, ["SIMPLES NACIONAL"], ["DAS"]);
  assert.equal(identificarTemplate("Simples Nacional - todas as guias", [das]), null);
  assert.equal(identificarTemplate("Pró-labore", [tpl(3, "PL", 1, ["PRO LABORE"])])?.id, 3);
});

test("cabeçalho, CNPJ do emissor e pontuação mínima", () => {
  const linhas = Array.from({ length: 20 }, (_, i) => `linha ${i}`);
  const r = limparRegras({ cabecalho: ["CONTA DE ENERGIA"] });
  assert.equal(avaliarRegras(prepararTexto(["Conta de energia", ...linhas].join("\n")), r).ok, true);
  assert.equal(avaliarRegras(prepararTexto([...linhas, "Conta de energia"].join("\n")), r).ok, false);
  const emissor = { ...r, cabecalho: [], cnpjEmissor: ["11444777000161"] };
  assert.equal(avaliarRegras(prepararTexto("CNPJ 11.444.777/0001-61"), emissor).pontos, 5);
  assert.equal(avaliarRegras(prepararTexto("CNPJ 11.222.333/0001-81"), emissor).ok, false);
  const alto = limparRegras({ alguma: ["A1", "B1"], minimo: 2 });
  assert.equal(avaliarRegras(prepararTexto("A1"), alto).ok, false);
  assert.equal(avaliarRegras(prepararTexto("A1 B1"), alto).ok, true);
  const v = avaliarTemplates("só A1", [tpl(9, "X", 1, [], ["A1", "B1"])]);
  assert.equal(v[0].ok, true);
  assert.deepEqual(v[0].casados, ["A1"]);
});

test("aprende frases fixas, emissor e rótulos com dois exemplos", () => {
  const exemplo = (nome: string, cpf: string, inst: string) => `CPFL PAULISTA
CONTA DE ENERGIA ELÉTRICA
CNPJ 11.444.777/0001-61
Cliente: ${nome}
CPF: ${cpf}
Nº da Instalação: ${inst}
Leitura atual 12/11/2026
Bandeira tarifária vigente
Consumo faturado kWh 230`;
  const s = aprenderComTextos([exemplo("JOAO DA SILVA", "529.982.247-25", "123456"), exemplo("MARIA SOUZA", "111.444.777-35", "654321")], ["JOAO DA SILVA"]);
  assert.ok(s.cabecalho.includes("CONTA DE ENERGIA ELETRICA"), s.cabecalho.join(";"));
  assert.ok([...s.cabecalho, ...s.todas].every((f) => !f.includes("JOAO") && !f.includes("MARIA")));
  assert.deepEqual(s.cnpjs.filter((c) => c.emTodos).map((c) => c.cnpj), ["11444777000161"]);
  assert.ok(s.rotulosCliente.includes("CPF"), s.rotulosCliente.join(";"));
  assert.ok(s.rotulosCodigo.some((r) => r.rotulo.includes("INSTALACAO")));
});

test("assinatura do layout: documento parecido de outro layout fica de fora", () => {
  const ass = ["CONTA DE ENERGIA ELETRICA", "LEITURA ATUAL", "BANDEIRA TARIFARIA", "CONSUMO FATURADO", "TARIFA SOCIAL", "ICMS", "PIS COFINS", "DEMONSTRATIVO", "AVISO IMPORTANTE", "AUTOLEITURA"];
  const r = limparRegras({ assinatura: ass, assinaturaMin: 80 });
  const mesmo = ass.slice(0, 9).join("\n");
  const outro = ["CONTA DE ENERGIA ELETRICA", "LEITURA ATUAL", "CONSUMO FATURADO", "ICMS", "OUTRA COISA"].join("\n");
  const a = avaliarRegras(prepararTexto(mesmo), r);
  assert.equal(a.ok, true);
  assert.equal(a.pontos, 9);
  assert.equal(avaliarRegras(prepararTexto(outro), r).ok, false);
});

test("empate na mesma prioridade não escolhe ninguém; prioridade diferente escolhe", () => {
  const a = tpl(1, "A", 20, ["BALANCETE"]);
  const b = tpl(2, "B", 20, ["BALANCETE", "VERIFICACAO"]);
  const e = escolherTemplate("Balancete de verificação", [a, b]);
  assert.equal(e.t, null);
  assert.deepEqual(e.empate.map((x) => x.id).sort(), [1, 2]);
  assert.equal(identificarTemplate("Balancete de verificação", [a, { ...b, prioridade: 25 }])?.id, 2);
  assert.equal(escolherTemplate("Balancete", [a, b]).t?.id, 1);
});

test("datas depois do rótulo e conferência quando não acha", () => {
  const tx = "Mês de referência: OUT/2026\nData de emissão 01/11/2026\nVencimento 25/11/2026\nPeríodo 09/2026";
  assert.equal(lerDataDepoisDoRotulo(tx, "Mês de referência", "competencia"), "2026-10-01");
  assert.equal(lerDataDepoisDoRotulo(tx, "Vencimento", "vencimento"), "2026-11-25");
  assert.equal(lerDataDepoisDoRotulo("Competência 05/2026", "competencia", "competencia"), "2026-05-01");
  assert.equal(lerDataDepoisDoRotulo("Referente a Janeiro de 2027", "Referente a", "competencia"), "2027-01-01");
  assert.equal(lerDataDepoisDoRotulo(tx, "Vencimento", "competencia"), "2026-11-01");
  const t1 = { categoria: "OUTROS", regras: limparRegras({ todas: ["X"], rotuloCompetencia: "Mês de referência", rotuloVencimento: "Vencimento" }) };
  assert.deepEqual(datasDoDocumento(tx, t1), { competencia: "2026-10-01", vencimento: "2026-11-25", problemas: [] });
  const t2 = { categoria: "OUTROS", regras: limparRegras({ todas: ["X"], rotuloVencimento: "Pagar até" }) };
  assert.equal(datasDoDocumento(tx, t2).problemas.length, 1);
  assert.equal(datasDoDocumento(tx, t2).vencimento, null);
});

test("aprender sugere assinatura e rótulos de data", () => {
  const ex = (n: string, mes: string, venc: string) => `CPFL PAULISTA\nCONTA DE ENERGIA ELÉTRICA\nCliente: ${n}\nMês de referência: ${mes}\nVencimento: ${venc}\nLeitura atual\nBandeira tarifária vigente\nConsumo faturado\nTarifa social de energia\nAviso importante ao consumidor\nDemonstrativo de tributos`;
  const s = aprenderComTextos([ex("JOAO DA SILVA", "10/2026", "25/11/2026"), ex("MARIA SOUZA", "09/2026", "27/10/2026")]);
  assert.ok(s.assinatura.length >= 5, s.assinatura.join(";"));
  assert.ok(s.assinatura.every((f) => !f.includes("JOAO") && !f.includes("MARIA")));
  assert.deepEqual(s.rotulosData.map((d) => d.rotulo).sort(), ["MES DE REFERENCIA", "VENCIMENTO"]);
  assert.equal(s.assinaturaMin, 80);
});
