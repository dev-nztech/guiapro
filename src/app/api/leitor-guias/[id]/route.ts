import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, t } from "@/db";
import { caminhoAbsoluto } from "@/lib/arquivos";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await auth();
  const escritorioId = Number((sessao?.user as unknown as { escritorioId?: number } | undefined)?.escritorioId);
  if (!escritorioId) return new Response("Não autenticado", { status: 401 });
  const [l] = await db
    .select({ caminho: t.leiturasGuia.arquivoPath, nome: t.leiturasGuia.nomeOriginal, status: t.leiturasGuia.status })
    .from(t.leiturasGuia)
    .where(and(eq(t.leiturasGuia.id, Number((await params).id)), eq(t.leiturasGuia.escritorioId, escritorioId)));
  if (!l || l.status === "descartada") return new Response("Não encontrado", { status: 404 });
  try {
    return new Response(await readFile(caminhoAbsoluto(l.caminho)), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(l.nome)}`, "Cache-Control": "private, no-store" },
    });
  } catch {
    return new Response("Arquivo não está mais no disco", { status: 410 });
  }
}
