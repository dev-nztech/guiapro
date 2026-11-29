// Rotina: AC Docs — gera as cobranças de documentos do mês e envia os lembretes. Cron: todo dia 08:00.
import "./_env";
import { db, t } from "../src/db";
import { enviarLembretes, gerarCobrancas } from "../src/lib/docs-servico";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("cobrar-documentos", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const g = await gerarCobrancas(e.id, hoje);
    const l = await enviarLembretes(e.id, hoje);
    partes.push(`${e.nome}: ${g.criadas} cobrança(s) nova(s); lembretes para ${l.empresas} empresa(s), ${l.itens} documento(s)${l.aviso ? ` — ${l.aviso}` : ""}`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
