import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ErroPlanilha, lerPlanilha, tipoPlanilha } from "./planilha";

// planilhas fictícias geradas pelo Excel (mesmo conteúdo nas duas)
// relativo a este arquivo (o pipeline roda os testes numa cópia em /tmp/t)
const fixture = (n: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${n}`, import.meta.url)));

for (const arq of ["planilha-teste.xlsx", "planilha-teste.xls"]) {
  test(`lê ${arq}`, () => {
    const b = fixture(arq);
    assert.equal(tipoPlanilha(b), arq.endsWith("x") ? "xlsx" : "xls");
    const l = lerPlanilha(b);
    assert.deepEqual(l[0], ["Nome da Obrigação ", "Mininome", "Departamento e Responsável", "Entrega Janeiro"]);
    assert.deepEqual(l[1], ["Obrigação de teste ção & <x>", "OBT", "Fiscal", "5º dia útil"]);
    assert.deepEqual(l[2], ["Segunda", "", "", "20", "3.25", "123456789", "Segunda fórmula", "Sim"]);
    assert.equal(l[3].every((x) => x === ""), true); // linha vazia no meio continua
    assert.equal(l[4][1], "日本語 €");
    // 700 textos distintos: no .xls passam de um registro SST e usam CONTINUE
    assert.equal(l.length, 704);
    for (const i of [0, 299, 450, 699]) assert.equal(l[4 + i][0], `Texto longo número ${i} com acentuação ÁÉÍÓÚ ãõç`);
  });
}

test("arquivo que não é planilha", () => {
  assert.equal(tipoPlanilha(new TextEncoder().encode("a;b;c\n1;2;3")), null);
  assert.throws(() => lerPlanilha(new TextEncoder().encode("a;b;c")), ErroPlanilha);
  assert.throws(() => lerPlanilha(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0])), ErroPlanilha);
});
