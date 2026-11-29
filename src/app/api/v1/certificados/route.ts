import { asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, json } from "@/lib/api-token";
import { diasAte } from "@/lib/certificados";

export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const linhas = await db
    .select({ id: t.certificados.id, titular: t.certificados.titular, documento: t.certificados.documento, tipo: t.certificados.tipo, empresa_id: t.certificados.empresaId, valido_ate: t.certificados.validoAte, renovado: t.certificados.renovado })
    .from(t.certificados)
    .where(eq(t.certificados.escritorioId, ctx.escritorioId))
    .orderBy(asc(t.certificados.validoAte));
  return json({ dados: linhas.map((c) => ({ ...c, dias_para_vencer: diasAte(hoje, c.valido_ate) })) });
}
