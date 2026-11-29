import { test } from "node:test";
import assert from "node:assert/strict";
import { ROTINAS, rotinasAtrasadas } from "./rotinas-agenda";

const H = 3_600_000;
const agora = Date.UTC(2026, 11, 1, 12);

test("atraso: só conta depois do intervalo esperado", () => {
  const ok = new Map<string, Date | null>(Object.keys(ROTINAS).map((r) => [r, new Date(agora - 2 * H)]));
  assert.deepEqual(rotinasAtrasadas(ok, new Date(agora - 100 * H), agora), []);
  ok.set("gerar-demandas", new Date(agora - 27 * H));
  ok.set("planejamento-semanal", new Date(agora - 6 * 24 * H)); // semanal: 6 dias ainda está em dia
  assert.deepEqual(rotinasAtrasadas(ok, new Date(agora - 100 * H), agora), ["gerar-demandas"]);
});

test("atraso: rotina que nunca rodou só alarma depois que o agendador está ativo há esse intervalo", () => {
  const vazio = new Map<string, Date | null>();
  assert.deepEqual(rotinasAtrasadas(vazio, null, agora), []); // agendador nunca rodou: nada a acusar ainda
  assert.deepEqual(rotinasAtrasadas(vazio, new Date(agora - 1 * H), agora), []); // recém-instalado
  const depois = rotinasAtrasadas(vazio, new Date(agora - 30 * H), agora);
  assert.ok(depois.includes("gerar-demandas") && depois.includes("backup"));
  assert.ok(!depois.includes("planejamento-semanal")); // semanal ainda dentro do prazo
  assert.ok(!depois.includes("robo-guias")); // opcional, não é vigiada
});

test("cada rotina tem tempo limite menor que o intervalo do cron quando roda várias vezes ao dia", () => {
  assert.ok(ROTINAS["enviar-fila"].limite < 15 * 60);
  assert.ok(ROTINAS["robo-guias"].limite < 5 * 60);
});
