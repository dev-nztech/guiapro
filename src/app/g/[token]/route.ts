import { readFile } from "node:fs/promises";
import { and, eq, isNull } from "drizzle-orm";
import { db, t } from "@/db";
import { caminhoAbsoluto } from "@/lib/arquivos";

/** Link do e-mail da guia: registra a primeira abertura (envelope "lido") e entrega o arquivo. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) return new Response("Link inválido", { status: 404 });
  const [a] = await db.select().from(t.demandaAnexos).where(eq(t.demandaAnexos.tokenLeitura, token)).limit(1);
  if (!a) return new Response("Link inválido ou arquivo removido", { status: 404 });
  const r = await db.update(t.demandaAnexos).set({ lidoEm: new Date() }).where(and(eq(t.demandaAnexos.id, a.id), isNull(t.demandaAnexos.lidoEm)));
  if ((r as unknown as [{ affectedRows: number }])[0].affectedRows > 0)
    await db.insert(t.demandaEventos).values({ demandaId: a.demandaId, usuarioId: null, acao: "anexo_lido", detalhe: { arquivo: a.nomeOriginal, via: "link do e-mail" } });
  try {
    return new Response(await readFile(caminhoAbsoluto(a.arquivoPath)), {
      headers: { "Content-Type": a.mime, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(a.nomeOriginal)}`, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
  } catch {
    return new Response("Arquivo não está mais disponível. Peça ao escritório para reenviar.", { status: 410 });
  }
}
