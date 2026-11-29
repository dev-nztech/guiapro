import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { saudeRotinas } from "@/lib/rotinas";

export const dynamic = "force-dynamic";

/**
 * Saúde para monitor externo (Uptime Kuma, Healthchecks.io…): 200 = tudo em dia; 503 = algo parou.
 * Sem dados de clientes. Com SAUDE_TOKEN definido no servidor, exige ?token=<valor>.
 */
export async function GET(req: Request) {
  const exigido = process.env.SAUDE_TOKEN;
  if (exigido) {
    const dado = Buffer.from(new URL(req.url).searchParams.get("token") ?? "");
    const esperado = Buffer.from(exigido);
    if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) return Response.json({ status: "nao_autorizado" }, { status: 401 });
  }
  const resposta = (corpo: Record<string, unknown>, ok: boolean) => Response.json({ ...corpo, verificado_em: new Date().toISOString() }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  try {
    await db.execute(sql`SELECT 1`);
  } catch {
    return resposta({ status: "erro", banco: "fora do ar" }, false);
  }
  const s = await saudeRotinas();
  const problemas = [...(s.vigiaOk ? [] : ["agendador (contêiner de rotinas) sem sinal"]), ...s.atrasadas.map((r) => `rotina atrasada: ${r}`)];
  return resposta(
    { status: problemas.length ? "atencao" : "ok", banco: "ok", agendador: s.vigiaOk ? "ok" : s.vigiaMin === null ? "nunca rodou" : `sem sinal há ${Math.round(s.vigiaMin)} min`, atrasadas: s.atrasadas, pausadas: s.pausadas, problemas },
    problemas.length === 0,
  );
}
