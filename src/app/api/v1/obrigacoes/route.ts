import { asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, json } from "@/lib/api-token";

export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const dados = await db
    .select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome, mininome: t.obrigacoes.mininome, tipo: t.obrigacoes.tipo, departamento: t.departamentos.nome, competencia_ref: t.obrigacoes.competenciaRef, passivel_multa: t.obrigacoes.passivelMulta, ativa: t.obrigacoes.ativa })
    .from(t.obrigacoes)
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .where(eq(t.obrigacoes.escritorioId, ctx.escritorioId))
    .orderBy(asc(t.obrigacoes.nome));
  return json({ dados });
}
