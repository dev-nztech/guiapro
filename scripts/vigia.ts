// Vigia das rotinas. Cron: a cada minuto (docker/crontab). Faz três coisas:
//  1) marca o sinal de vida (a tela e /api/saude sabem que o cron está rodando);
//  2) executa os pedidos "Rodar agora" feitos na tela — cada um num processo separado, igual ao cron
//     (rodar-rotina.sh: flock + timeout + log), para nunca rodar dentro do site;
//  3) avisa por e-mail quando uma rotina atrasa e quando normaliza (uma vez cada).
// Não grava em rotinas_execucoes (seriam 1.440 linhas por dia): só escreve no log quando faz algo.
import "./_env";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { and, asc, eq, lt } from "drizzle-orm";
import { db, pool, t } from "../src/db";
import { comTravaBanco, marcarSinalVigia, ROTINAS, vigiarAtrasos } from "../src/lib/rotinas";

const SCRIPT_DOCKER = process.env.ROTINAS_SCRIPT || "/app/docker/rodar-rotina.sh";

function iniciar(rotina: string, limite: number) {
  const env = { ...process.env, ROTINA_MANUAL: "1" };
  if (existsSync(SCRIPT_DOCKER)) {
    // processo novo e independente; fecha os descritores das travas do flock herdados do vigia
    spawn("bash", ["-c", 'exec 8>&- 9>&-; exec setsid "$0" "$1" "$2" >/dev/null 2>&1', SCRIPT_DOCKER, rotina, String(limite)], { detached: true, stdio: "ignore", env }).unref();
  } else {
    // desenvolvimento (Windows/sem Docker): npm run <rotina>
    spawn(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "-s", rotina], { detached: true, stdio: "ignore", env, cwd: process.cwd(), windowsHide: true, shell: process.platform === "win32" }).unref();
  }
}

async function main() {
  const r = await comTravaBanco("vigia", async () => {
    const msgs: string[] = [];
    await marcarSinalVigia();
    // pedido parado há mais de 1 hora (vigia esteve fora do ar): cancela, para não disparar tarde demais
    await db.update(t.rotinasPedidos).set({ status: "cancelado" }).where(and(eq(t.rotinasPedidos.status, "pendente"), lt(t.rotinasPedidos.pedidoEm, new Date(Date.now() - 3_600_000))));
    const pendentes = await db.select().from(t.rotinasPedidos).where(eq(t.rotinasPedidos.status, "pendente")).orderBy(asc(t.rotinasPedidos.id)).limit(10);
    const iniciadas = new Set<string>();
    for (const p of pendentes) {
      const info = ROTINAS[p.rotina];
      if (!info || iniciadas.has(p.rotina)) {
        await db.update(t.rotinasPedidos).set({ status: "cancelado" }).where(eq(t.rotinasPedidos.id, p.id));
        continue;
      }
      iniciar(p.rotina, info.limite);
      iniciadas.add(p.rotina);
      await db.update(t.rotinasPedidos).set({ status: "iniciado", iniciadoEm: new Date() }).where(eq(t.rotinasPedidos.id, p.id));
      msgs.push(`"Rodar agora" iniciou ${p.rotina} (pedido #${p.id})`);
    }
    msgs.push(...(await vigiarAtrasos()));
    return msgs;
  });
  if (r.rodou && r.valor.length) {
    const hora = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
    for (const m of r.valor) console.log(`[${hora}] vigia: ${m}`);
  }
}

main()
  .catch((e) => { console.error("vigia: ERRO —", (e as Error)?.stack ?? e); process.exitCode = 1; })
  .finally(() => pool.end());
