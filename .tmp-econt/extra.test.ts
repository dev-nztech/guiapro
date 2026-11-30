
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
  const r = { todas: [], alguma: [], nenhuma: [], cabecalho: ["CONTA DE ENERGIA"], cnpjEmissor: [], minimo: 1 };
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
