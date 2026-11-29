// Rotina: avisos de vencimento de certificados digitais (faixas de dias das Configurações). Cron: todo dia 07:30.
import "./_env";
import { db, t } from "../src/db";
import { avisarCertificados } from "../src/lib/certificados-servico";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("avisar-certificados", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const r = await avisarCertificados(e.id, hoje);
    partes.push(`${e.nome}: ${r.avisos} aviso(s)${r.aviso ? ` — ${r.aviso}` : ""}`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
