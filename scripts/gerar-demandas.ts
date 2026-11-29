// Rotina: gera as demandas do mês de todos os escritórios. Cron: todo dia 00:30.
// Pode rodar quantas vezes quiser: demandas que já existem não são duplicadas.
import "./_env";
import { db, t } from "../src/db";
import { gerarDemandas } from "../src/lib/gerar-demandas";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("gerar-demandas", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const r = await gerarDemandas(e.id, hoje);
    partes.push(`${e.nome}: ${r.inseridas} nova(s) de ${r.candidatas} calculada(s) para ${r.meses.join(", ")}`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
