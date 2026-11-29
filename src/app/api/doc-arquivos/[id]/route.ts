import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { caminhoAbsoluto } from "@/lib/arquivos";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessao();
  if (s.perm.documentos < 1) return new Response("Sem acesso", { status: 403 });
  const { id } = await params;
  const [a] = await db
    .select({ caminho: t.docCobrancaArquivos.arquivoPath, nome: t.docCobrancaArquivos.nomeOriginal, mime: t.docCobrancaArquivos.mime })
    .from(t.docCobrancaArquivos)
    .innerJoin(t.docCobrancas, eq(t.docCobrancas.id, t.docCobrancaArquivos.cobrancaId))
    .where(and(eq(t.docCobrancaArquivos.id, Number(id)), eq(t.docCobrancas.escritorioId, s.escritorioId)))
    .limit(1);
  if (!a) return new Response("Não encontrado", { status: 404 });
  try {
    const conteudo = await readFile(caminhoAbsoluto(a.caminho));
    return new Response(new Uint8Array(conteudo), {
      headers: { "Content-Type": a.mime, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`, "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response("Arquivo não está mais no disco", { status: 410 });
  }
}
