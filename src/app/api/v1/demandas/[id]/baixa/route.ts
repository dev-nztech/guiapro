import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, erroApi, json } from "@/lib/api-token";

/** Dá baixa (entregue) numa demanda em aberto. Corpo JSON: { "protocolo": "...", "comentario": "..." }. Não envia e-mail. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await autenticarApi(req, "escrita");
  if (ctx instanceof Response) return ctx;
  const id = Number((await params).id);
  let corpo: { protocolo?: unknown; comentario?: unknown } = {};
  try {
    const txt = await req.text();
    corpo = txt ? JSON.parse(txt) : {};
  } catch {
    return erroApi(400, "Corpo deve ser JSON.");
  }
  const protocolo = typeof corpo.protocolo === "string" && corpo.protocolo.trim() ? corpo.protocolo.trim().slice(0, 120) : "OK";
  const comentario = typeof corpo.comentario === "string" ? corpo.comentario.trim().slice(0, 2000) : "";

  const [d] = await db.select({ status: t.demandas.status, exigirRobo: t.obrigacoes.exigirRobo }).from(t.demandas).innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId)).where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, ctx.escritorioId)));
  if (!d) return erroApi(404, "Demanda não encontrada.");
  if (d.status !== "pendente" && d.status !== "justificada") return erroApi(409, `A demanda já está ${d.status}.`);
  const [r] = await db
    .update(t.demandas)
    .set({ status: "entregue", protocolo, entregueEm: new Date(), entreguePor: null, ...(comentario ? { comentarioInterno: comentario } : {}) })
    .where(and(eq(t.demandas.id, id), inArray(t.demandas.status, ["pendente", "justificada"])));
  if ((r as unknown as { affectedRows: number }).affectedRows === 0) return erroApi(409, "A demanda foi alterada ao mesmo tempo. Consulte de novo.");
  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: null, acao: "entregue", detalhe: { protocolo, via: "api", token: ctx.tokenId } });
  return json({ id, status: "entregue", protocolo });
}
