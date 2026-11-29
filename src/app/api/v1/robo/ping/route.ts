import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, json } from "@/lib/api-token";

/** e-Contínuo: o agente testa a conexão e o token (precisa de escopo escrita). */
export async function GET(req: Request) {
  const ctx = await autenticarApi(req, "escrita");
  if (ctx instanceof Response) return ctx;
  const [e] = await db.select({ nome: t.escritorios.nome }).from(t.escritorios).where(eq(t.escritorios.id, ctx.escritorioId));
  return json({ ok: true, escritorio: e?.nome ?? null });
}
