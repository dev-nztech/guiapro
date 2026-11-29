import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, t } from "@/db";
import { caminhoAbsoluto } from "@/lib/arquivos";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await auth();
  const escritorioId = Number((sessao?.user as unknown as { escritorioId?: number } | undefined)?.escritorioId);
  if (!escritorioId) return new Response("Não autenticado", { status: 401 });

  const { id } = await params;
  const [a] = await db
    .select({ caminho: t.empresaArquivos.arquivoPath, nome: t.empresaArquivos.nomeOriginal, mime: t.empresaArquivos.mime })
    .from(t.empresaArquivos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaArquivos.empresaId))
    .where(and(eq(t.empresaArquivos.id, Number(id)), eq(t.empresas.escritorioId, escritorioId)))
    .limit(1);
  if (!a) return new Response("Não encontrado", { status: 404 });

  try {
    const conteudo = await readFile(caminhoAbsoluto(a.caminho));
    return new Response(conteudo, {
      headers: {
        "Content-Type": a.mime,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Arquivo não está mais no disco", { status: 410 });
  }
}
