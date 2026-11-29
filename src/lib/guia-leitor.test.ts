import { test } from "node:test";
import assert from "node:assert/strict";
import { escolherDemanda, lerDadosGuia, pontuarDemanda } from "./guia-leitor";
import { extrairTextoPdf } from "./pdf-texto";

// DARF fictício (CNPJ de exemplo), gerado com reportlab e recompactado com object streams (PDF 1.5)
const PDF_DARF = "JVBERi0xLjUKJb/3ov4KMSAwIG9iago8PCAvVHlwZSAvT2JqU3RtIC9MZW5ndGggNDI3IC9GaWx0ZXIgL0ZsYXRlRGVjb2RlIC9OIDcgL0ZpcnN0IDM5ID4+CnN0cmVhbQp4nI1RwW6bQBC99yveLXBwFhawoYosxXZRo8QRclz14Piwhqm7Fd5Fu0sb/r4CbKWKFDWnGb2Z92bmDUeACHyKGGGYIgEPE0wRZRlmiBOOFNMs+XRzA5aHiBBgA5ZzxEM2nw+VhbCUa+XAvlL9m5wsBdgXVepKqiPYd6lulZWvwKM40aDHntqD6xoC23YNhWMAG7Te154sdF19ZAD/yIClVo6Us8jG49ZUSbHQL9ghQIAkS675LJkijcPrNM1S7MEKYUg5pCNjQ1a3piSLwaZem4+VwujyiRx2YMUqB9vSiwO7O4kjLc5xeY532GM+B9toJxwhANsaoQbJHh73LsSRLnv3+VpXBPbN0qNW57K9bDUylsKJWh8vpNvW/dQGnlBadSfdWh9saUg4qdWqn+utPvOAT8OQz3gUZXE6CaKrILi69L0l31P3R5vKwvPB1rr6n0hhdNWWZOBtqNHGPYgDemse5MEI02GCZ083pEZHn31/eOEvKh28VtmGSvlDUuWDbaWrqQddnwyIEU1DFVguakuv/22VQwh2LyuLHZLBnv2/ltq+9y/HneJ2ZW5kc3RyZWFtCmVuZG9iago5IDAgb2JqCjw8IC9MZW5ndGggMzk2IC9GaWx0ZXIgL0ZsYXRlRGVjb2RlID4+CnN0cmVhbQp4nIWTzW6jMBRG932Ku5wZFXN/bGy666TNohpVUYW6YmOBO6IqcQXk/UeQhGmlWGHBwrrfOdZ3ZQIEBFr+TQ/wu4J8S0AM1RuQVhqqP/BY3SznfPGcTgiN4BCh6uHHQ2wOfdhPEdoA98MQGt/6WrStRcty+BKa0E1+hG1ow+C7ETJ4uH/Z/oTqHapfq5KgXIyo3EWjtUfjLgy1GBPbo/LzMPz3fWeew2K0Kgu9EoRywpyRi8vzs8zoZfS5Fst9GCK0ETa7LcQDbJ53TwkRlUprWtNEipmViOSISJmjtFDcEtnUUkjb/Y3Q+nN1CZktVen0miSLLo1nPq7LT36u7TXsm27Z25XKTjnGnOhKZVgso6/+Iw5zXbuh2zfdp/9IKAqtSstrjhSLvjVpQVHiN8EIT4chjgm6Y6VdsYbwFjFNtvoLuYrTtTufA9fvfHomzjjC+SPOCESbAsUZspg5IGJmEUHEjMDR3DIRo80kyTXuyH3su6lrI4Qe0JxXBLVoHIHwjvgLAW7+ARzO6sxlbmRzdHJlYW0KZW5kb2JqCjEwIDAgb2JqCjw8IC9UeXBlIC9YUmVmIC9MZW5ndGggMzcgL0ZpbHRlciAvRmxhdGVEZWNvZGUgL0RlY29kZVBhcm1zIDw8IC9Db2x1bW5zIDQgL1ByZWRpY3RvciAxMiA+PiAvVyBbIDEgMiAxIF0gL0luZm8gNyAwIFIgL1Jvb3QgNiAwIFIgL1NpemUgMTEgL0lEIFs8Nzc3M2IxNjMwYzlkNTM1YzNkOTI0MjVlYjhhZjcxZTk+PDk1MjcxNzExODVkMDRkZjY1Yjc4Nzk4MGI0NmZhZTA3Pl0gPj4Kc3RyZWFtCnicY2JgYGBgYmTgBxGfGJgYGBgYcRP/mWR/MTEwXmYAAD+BBAwKZW5kc3RyZWFtCmVuZG9iagpzdGFydHhyZWYKMTAwOQolJUVPRgo=";

const DAS = `Documento de Arrecadação do Simples Nacional
CNPJ: 11.222.333/0001-81 Razão Social: EMPRESA FICTÍCIA DE TESTE LTDA
Período de Apuração: Outubro/2026
Data de Vencimento: 20/11/2026
Pagar este documento até 20/11/2026
Valor Total do Documento: 3.456,78
85860000034-5 56780328262-1 01107202631-2 21234567890-1`;

test("extrai texto de PDF com object streams e lê o DARF", () => {
  const txt = extrairTextoPdf(Buffer.from(PDF_DARF, "base64"));
  assert.match(txt, /Receitas Federais/);
  const g = lerDadosGuia(txt);
  assert.equal(g.tipo, "DARF");
  assert.deepEqual(g.cnpjs, ["11222333000181"]);
  assert.equal(g.valorCentavos, 123456);
  assert.equal(g.vencimento, "2026-11-20");
  assert.equal(g.competencia, "2026-10-01");
  assert.equal(g.codigoBarras?.length, 48);
});

test("lê DAS com competência por extenso", () => {
  const g = lerDadosGuia(DAS);
  assert.equal(g.tipo, "DAS");
  assert.equal(g.valorCentavos, 345678);
  assert.equal(g.vencimento, "2026-11-20");
  assert.equal(g.competencia, "2026-10-01");
});

test("ignora CNPJ com dígito errado e usa a maior data sem rótulo", () => {
  const g = lerDadosGuia("GPS 11.222.333/0001-82 pago 01/11/2026 até 15/11/2026 total 10,00");
  assert.deepEqual(g.cnpjs, []);
  assert.equal(g.tipo, "GPS");
  assert.equal(g.vencimento, "2026-11-15");
  assert.equal(g.competencia, null);
});

test("não lê arquivo que não é PDF", () => {
  assert.throws(() => extrairTextoPdf(Buffer.from("olá")), /não é um PDF/);
});

test("pontua e escolhe a demanda certa", () => {
  const g = lerDadosGuia(DAS);
  const c = [
    { id: 1, competencia: "2026-10-01", prazoLegal: "2026-11-20", obrigacao: "DAS - Simples Nacional" },
    { id: 2, competencia: "2026-10-01", prazoLegal: "2026-11-25", obrigacao: "DCTFWeb" },
    { id: 3, competencia: "2026-09-01", prazoLegal: "2026-10-20", obrigacao: "DAS - Simples Nacional" },
  ].map((d) => ({ ...d, pontos: pontuarDemanda(g, d) }));
  assert.deepEqual(c.map((x) => x.pontos), [8, 4, 2]);
  assert.equal(escolherDemanda(c)?.id, 1);
  assert.equal(escolherDemanda([{ id: 1, pontos: 4 }, { id: 2, pontos: 4 }]), null);
  assert.equal(escolherDemanda([{ id: 1, pontos: 3 }]), null);
});
