// Rotina: lembra o cliente das guias enviadas, não lidas, que vencem em breve. Cron: todo dia 08:30.
import "./_env";
import { db, t } from "../src/db";
import { enviarLembretesVencimento } from "../src/lib/lembrete-vencimento";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("lembrar-vencimentos", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const r = await enviarLembretesVencimento(e.id, hoje);
    partes.push(`${e.nome}: ${r.empresas} empresa(s), ${r.guias} guia(s)${r.aviso ? ` — ${r.aviso}` : ""}`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
