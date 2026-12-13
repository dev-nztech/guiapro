import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { condEmpresasRestritas } from "@/data/empresas";
import { exigirSessao } from "@/data/sessao";
import { caminhoAbsoluto } from "@/lib/arquivos";

/** Arquivo da empresa: usuário ativo, no horário e com a empresa dentro dos seus filtros forçados. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessao();
  const { id } = await params;
  const [a] = await db
    .select({ caminho: t.empresaArquivos.arquivoPath, nome: t.empresaArquivos.nomeOriginal, mime: t.empresaArquivos.mime })
    .from(t.empresaArquivos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaArquivos.empresaId))
    .where(and(eq(t.empresaArquivos.id, Number(id)), eq(t.empresas.escritorioId, s.escritorioId), condEmpresasRestritas(s)))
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
