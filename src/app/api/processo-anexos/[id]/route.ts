import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { obterProcesso } from "@/data/processos";
import { caminhoAbsoluto } from "@/lib/arquivos";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessao();
  const { id } = await params;
  const [a] = await db
    .select({ caminho: t.processoAnexos.arquivoPath, nome: t.processoAnexos.nomeOriginal, mime: t.processoAnexos.mime, processoId: t.processoAnexos.processoId })
    .from(t.processoAnexos)
    .innerJoin(t.processos, eq(t.processos.id, t.processoAnexos.processoId))
    .where(and(eq(t.processoAnexos.id, Number(id)), eq(t.processos.escritorioId, s.escritorioId)))
    .limit(1);
  if (!a || !(await obterProcesso(s, a.processoId))) return new Response("Não encontrado", { status: 404 });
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
