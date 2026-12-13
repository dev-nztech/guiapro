import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { condVisibilidade } from "@/data/demandas";
import { exigirSessao } from "@/data/sessao";
import { caminhoAbsoluto } from "@/lib/arquivos";

/** Anexo de demanda: usuário ativo, no horário e que pode ver a demanda (mesma regra da tela). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessao();
  const { id } = await params;
  const [a] = await db
    .select({ caminho: t.demandaAnexos.arquivoPath, nome: t.demandaAnexos.nomeOriginal, mime: t.demandaAnexos.mime })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .where(and(eq(t.demandaAnexos.id, Number(id)), eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s)))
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
