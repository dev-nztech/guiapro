import { exigirSessao } from "@/data/sessao";
import { verificarInstalacao } from "@/data/instalacao";
import { dumpSql } from "@/lib/backup";

export const dynamic = "force-dynamic";

/** O dump leva o banco inteiro (todos os escritórios): só admin e só com um escritório. */
export async function GET() {
  const s = await exigirSessao();
  const { msg } = await verificarInstalacao(s);
  if (msg) return new Response(msg, { status: 403 });
  const enc = new TextEncoder();
  const it = dumpSql();
  const corpo = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      const { value, done } = await it.next();
      if (done) ctrl.close();
      else ctrl.enqueue(enc.encode(value));
    },
  });
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return new Response(corpo, { headers: { "Content-Type": "application/sql; charset=utf-8", "Content-Disposition": `attachment; filename="backup-banco-${dia}.sql"`, "Cache-Control": "no-store" } });
}
