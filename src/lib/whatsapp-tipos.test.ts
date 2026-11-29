import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirModelo, defTipo, valorVariavel, type ModeloMeta } from "./whatsapp-tipos";

const guia = defTipo("guia")!;
const lembrete = defTipo("lembrete_vencimento")!;
const modelo = (corpo: string, cab?: string, extra: Partial<ModeloMeta> = {}): ModeloMeta => ({
  name: "envio_guia", language: "pt_BR", status: "APPROVED",
  components: [...(cab ? [{ type: "HEADER", format: cab }] : []), { type: "BODY", text: corpo }], ...extra,
});

test("modelo de guia certo: documento + 4 variáveis numeradas", () => {
  const r = conferirModelo(guia, modelo("Guia {{2}} da {{1}}, comp. {{3}}, vence {{4}}", "DOCUMENT"), "pt_BR");
  assert.deepEqual(r.problemas, []);
  assert.equal(r.formato, "posicional");
});

test("modelo nomeado é aceito com as variáveis do sistema", () => {
  const r = conferirModelo(guia, modelo("Guia {{obrigacao}} da {{empresa}} vence {{vencimento}}", "DOCUMENT", { parameter_format: "NAMED" }), "pt_BR");
  assert.deepEqual(r.problemas, []);
  assert.equal(r.formato, "nomeado");
});

test("recusa: sem documento, variáveis a mais/menos, não aprovado, inexistente", () => {
  assert.ok(conferirModelo(guia, modelo("{{1}} {{2}} {{3}} {{4}}", "TEXT"), "pt_BR").problemas.some((p) => p.includes("Documento")));
  assert.ok(conferirModelo(guia, modelo("{{1}} {{2}}", "DOCUMENT"), "pt_BR").problemas.length);
  assert.ok(conferirModelo(guia, modelo("{{1}} {{2}} {{3}} {{4}} {{5}}", "DOCUMENT"), "pt_BR").problemas.length);
  assert.ok(conferirModelo(guia, modelo("{{1}} {{2}} {{3}} {{4}}", "DOCUMENT", { status: "PENDING" }), "pt_BR").problemas.some((p) => p.includes("PENDING")));
  assert.ok(conferirModelo(guia, undefined, "pt_BR").problemas[0].includes("não encontrado"));
  assert.ok(conferirModelo(guia, modelo("{{empresa}} {{cnpj}}", "DOCUMENT", { parameter_format: "NAMED" }), "pt_BR").problemas.some((p) => p.includes("cnpj")));
});

test("lembrete: sem anexo, 3 variáveis", () => {
  assert.deepEqual(conferirModelo(lembrete, modelo("Guias da {{1}}: {{2}}. Primeiro vencimento {{3}}."), "pt_BR").problemas, []);
  assert.ok(conferirModelo(lembrete, modelo("{{1}} {{2}} {{3}}", "DOCUMENT"), "pt_BR").problemas.length);
});

test("valor de variável segue a regra da Meta", () => {
  assert.equal(valorVariavel("a\nb\tc"), "a b c");
  assert.equal(valorVariavel("x      y"), "x   y");
  assert.equal(valorVariavel(""), "-");
  assert.equal(valorVariavel(null), "-");
  assert.equal(valorVariavel("z".repeat(2000)).length, 1024);
});
