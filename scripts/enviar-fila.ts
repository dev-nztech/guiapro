// Rotina: envia as guias da fila (agendadas no horário do departamento, e as "imediatas" que falharam).
// Cron: a cada 15 min no horário comercial. Uma execução por vez (trava no MySQL + flock no cron).
import "./_env";
import { processarFila } from "../src/lib/fila-email";
import { executarRotina } from "../src/lib/rotinas";

executarRotina("enviar-fila", async () => {
  const r = await processarFila();
  return `${r.grupos} e-mail(s), ${r.enviados} guia(s) enviada(s), ${r.falhas} falha(s)${r.aviso ? ` — ${r.aviso}` : ""}`;
});
