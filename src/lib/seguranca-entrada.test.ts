import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirAssinatura } from "./assinatura-arquivo";
import { celulaCsv } from "./csv";
import { ipDoCliente } from "./ip";

const b = (s: string) => new TextEncoder().encode(s);
const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

test("upload: aceita arquivos verdadeiros", () => {
  assert.equal(conferirAssinatura(b("%PDF-1.7\n..."), "application/pdf"), null);
  assert.equal(conferirAssinatura(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), "image/png"), null);
  assert.equal(conferirAssinatura(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"), null);
  assert.equal(conferirAssinatura(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1]), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), null);
  assert.equal(conferirAssinatura(b('﻿<?xml version="1.0"?><nfeProc/>'), "text/xml"), null);
  assert.equal(conferirAssinatura(b("linha 1\nlinha 2"), "text/plain"), null);
});

test("upload: recusa HTML/script disfarçado", () => {
  assert.ok(conferirAssinatura(b("<html><script>alert(1)</script>"), "application/pdf"));
  assert.ok(conferirAssinatura(b("<!DOCTYPE html><p>oi"), "text/plain"));
  assert.ok(conferirAssinatura(b("  <svg onload=alert(1)>"), "text/xml"));
  assert.ok(conferirAssinatura(b('<?xml version="1.0"?><a><script>x</script></a>'), "application/xml"));
  assert.ok(conferirAssinatura(b("GIF89a"), "image/png"));
  assert.ok(conferirAssinatura(new Uint8Array([0x4d, 0x5a, 0x90, 0]), "application/zip")); // .exe
  assert.ok(conferirAssinatura(new Uint8Array([0x61, 0, 0x62]), "text/plain")); // binário
  assert.ok(conferirAssinatura(b("%PDF-1.7"), "text/html"));
});

test("CSV: neutraliza fórmulas e escapa separadores", () => {
  assert.equal(celulaCsv("=HYPERLINK(\"http://x\")"), `"'=HYPERLINK(""http://x"")"`);
  assert.equal(celulaCsv("+55 11"), "'+55 11");
  assert.equal(celulaCsv("-1"), "'-1");
  assert.equal(celulaCsv("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(celulaCsv("\t=1"), "'\t=1");
  assert.equal(celulaCsv("  =1"), "'  =1");
  assert.equal(celulaCsv("a;b"), '"a;b"');
  assert.equal(celulaCsv("Empresa Ltda"), "Empresa Ltda");
  assert.equal(celulaCsv(null), "");
  assert.equal(celulaCsv(42), "42");
});

test("IP: usa X-Real-IP ou o último X-Forwarded-For (o primeiro é forjável)", () => {
  assert.equal(ipDoCliente(h({ "x-real-ip": "200.1.2.3", "x-forwarded-for": "1.1.1.1" })), "200.1.2.3");
  assert.equal(ipDoCliente(h({ "x-forwarded-for": "6.6.6.6, 200.1.2.3" })), "200.1.2.3");
  assert.equal(ipDoCliente(h({})), "local");
  assert.equal(ipDoCliente(undefined), "local");
});
