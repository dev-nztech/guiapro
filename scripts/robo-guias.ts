// e-Contínuo (robô de guias). Uso:
//   npm run robo-guias            → lê a pasta uma vez (bom para cron a cada 5 min)
//   npm run robo-guias -- --vigiar → fica rodando e confere a pasta a cada minuto
// Variáveis: ROBO_PASTA (obrigatória), ROBO_ESCRITORIO_ID (padrão: o primeiro), ROBO_BAIXAR=0 (só lê),
//            ROBO_ENVIO=nao|imediato|agendado|pre_agendado (padrão: o envio padrão das Configurações).
import "./_env";
import { asc } from "drizzle-orm";
import { db, t } from "../src/db";
import { executarRotina } from "../src/lib/rotinas";
import { processarPasta } from "../src/lib/robo-guias";

async function rodada(): Promise<string> {
  if (!process.env.ROBO_PASTA) return "ROBO_PASTA não definida: nada a fazer.";
  const [e] = await db.select({ id: t.escritorios.id }).from(t.escritorios).orderBy(asc(t.escritorios.id)).limit(1);
  const id = Number(process.env.ROBO_ESCRITORIO_ID) || e?.id;
  if (!id) throw new Error("Nenhum escritório no banco.");
  const r = await processarPasta(id);
  return `lidas ${r.lidos}, baixadas ${r.baixados}, para conferir ${r.pendentes}${r.erros.length ? ` — ${r.erros.slice(0, 5).join("; ")}` : ""}`;
}

if (process.argv.includes("--vigiar")) {
  console.log(`Vigiando ${process.env.ROBO_PASTA} (Ctrl+C para parar)…`);
  (async () => {
    for (;;) {
      const hora = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });
      await rodada().then((m) => { if (!m.startsWith("lidas 0,") || m.includes("—")) console.log(`[${hora}] ${m}`); }).catch((err) => console.error("Erro:", (err as Error).message));
      await new Promise((r) => setTimeout(r, 60_000));
    }
  })();
} else {
  executarRotina("robo-guias", rodada);
}
