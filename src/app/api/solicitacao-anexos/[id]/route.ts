import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { obterSolicitacao } from "@/data/solicitacoes";
import { sessaoPortal } from "@/data/portal";
import { caminhoAbsoluto } from "@/lib/arquivos";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [a] = await db
    .select({
      caminho: t.solicitacaoAnexos.arquivoPath,
      nome: t.solicitacaoAnexos.nomeOriginal,
      mime: t.solicitacaoAnexos.mime,
      interno: t.solicitacaoAnexos.interno,
      solicitacaoId: t.solicitacaoAnexos.solicitacaoId,
      empresaId: t.solicitacoes.empresaId,
      escritorioId: t.solicitacoes.escritorioId,
      origem: t.solicitacoes.origem,
    })
    .from(t.solicitacaoAnexos)
    .innerJoin(t.solicitacoes, eq(t.solicitacoes.id, t.solicitacaoAnexos.solicitacaoId))
    .where(eq(t.solicitacaoAnexos.id, Number(id)))
    .limit(1);
  if (!a) return new Response("Não encontrado", { status: 404 });

  let liberado = false;
  if ((await auth())?.user) {
    const s = await exigirSessao();
    liberado = Boolean(await obterSolicitacao(s, a.solicitacaoId));
  } else {
    const p = await sessaoPortal();
    liberado = Boolean(p && !a.interno && a.origem === "cliente" && a.empresaId === p.empresaId && a.escritorioId === p.escritorioId);
  }
  if (!liberado) return new Response("Não encontrado", { status: 404 });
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
