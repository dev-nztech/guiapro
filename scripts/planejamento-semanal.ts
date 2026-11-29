// Rotina: planejamento semanal por e-mail (usuários que ativaram em Meu perfil). Cron: segunda 07:00.
// Não manda em dobro: cada usuário guarda a semana do último envio.
import "./_env";
import { db, t } from "../src/db";
import { enviarPlanejamentos } from "../src/lib/planejamento-email";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("planejamento-semanal", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const r = await enviarPlanejamentos(e.id, hoje);
    partes.push(`${e.nome}: ${r.enviados} planejamento(s) enviado(s)${r.aviso ? ` — ${r.aviso}` : ""}`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
