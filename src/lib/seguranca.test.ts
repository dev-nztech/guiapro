import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { base32, codigoTotp, deBase32, verificarTotp } from "./totp";
import { cifrar, decifrar } from "./cifra";
import { dentroDaJanela, descreverJanela } from "./acesso";

test("TOTP segue a RFC 6238 (SHA-1)", () => {
  const k = Buffer.from("12345678901234567890");
  assert.equal(codigoTotp(k, 59, 8), "94287082");
  assert.equal(codigoTotp(k, 1111111109, 8), "07081804");
  assert.equal(codigoTotp(k, 1234567890, 8), "89005924");
  assert.equal(codigoTotp(k, 59), "287082");
});

test("base32 ida e volta e verificação com tolerância de 30 s", () => {
  const b = randomBytes(20);
  assert.deepEqual(deBase32(base32(b)), b);
  const s = base32(Buffer.from("12345678901234567890"));
  assert.equal(verificarTotp(s, "287082", 59), true);
  assert.equal(verificarTotp(s, "287082", 89), true); // período seguinte ainda aceita o anterior
  assert.equal(verificarTotp(s, "287082", 200), false);
  assert.equal(verificarTotp(s, "12", 59), false);
});

test("cifra e decifra; chave errada falha", () => {
  const k = randomBytes(32);
  const c = cifrar("senha-de-teste", k);
  assert.notEqual(c, "senha-de-teste");
  assert.equal(decifrar(c, k), "senha-de-teste");
  assert.throws(() => decifrar(c, randomBytes(32)));
});

test("janela de acesso por dia e horário", () => {
  const j = { dias: "1,2,3,4,5", inicio: "08:00:00", fim: "18:00:00" };
  assert.equal(dentroDaJanela(j, { dia: 1, hora: "09:00:00" }), true);
  assert.equal(dentroDaJanela(j, { dia: 1, hora: "19:00:00" }), false);
  assert.equal(dentroDaJanela(j, { dia: 0, hora: "09:00:00" }), false);
  assert.equal(dentroDaJanela({ dias: null, inicio: "22:00:00", fim: "06:00:00" }, { dia: 3, hora: "23:30:00" }), true);
  assert.equal(dentroDaJanela({ dias: null, inicio: null, fim: null }, { dia: 6, hora: "03:00:00" }), true);
  assert.equal(descreverJanela(j), "seg, ter, qua, qui, sex, das 08:00 às 18:00");
});
