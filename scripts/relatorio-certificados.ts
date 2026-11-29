// Rotina: relatório diário aos administradores com certificados vencidos e vencendo em até N dias
// (N em Certificados › Relatório diário, padrão 5). Cron: todo dia 07:15. Um envio por dia.
import "./_env";
import { db, t } from "../src/db";
import { relatorioCertificadosAdmins } from "../src/lib/certificados-servico";
import { executarRotina } from "../src/lib/rotinas";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

executarRotina("relatorio-certificados", async () => {
  const partes: string[] = [];
  for (const e of await db.select({ id: t.escritorios.id, nome: t.escritorios.nome }).from(t.escritorios)) {
    const r = await relatorioCertificadosAdmins(e.id, hoje);
    partes.push(`${e.nome}: ${r.aviso ?? `enviado a ${r.destinatarios} administrador(es), ${r.certificados} certificado(s)`}`);
  }
  return partes.join(" | ") || "nenhum escritório";
});
