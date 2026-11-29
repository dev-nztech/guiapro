// Rotina: inicia os processos recorrentes cuja data chegou. Cron: todo dia 01:00.
// Não duplica: a "próxima data" de cada recorrência avança ao criar.
import "./_env";
import { db, t } from "../src/db";
import { gerarRecorrentes } from "../src/lib/processos-servico";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("gerar-processos", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const r = await gerarRecorrentes(e.id, hoje);
    partes.push(`${e.nome}: ${r.criados} processo(s) iniciado(s)`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
