import { readFile } from "node:fs/promises";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { sessaoPortal } from "@/data/portal";
import { caminhoAbsoluto } from "@/lib/arquivos";

/** Download de guia pelo cliente. Marca a guia como lida na primeira abertura. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await sessaoPortal();
  if (!p) return new Response("Não autenticado", { status: 401 });
  const { id } = await params;
  const [a] = await db
    .select({ id: t.demandaAnexos.id, demandaId: t.demandaAnexos.demandaId, caminho: t.demandaAnexos.arquivoPath, nome: t.demandaAnexos.nomeOriginal, mime: t.demandaAnexos.mime, lidoEm: t.demandaAnexos.lidoEm, departamentoId: t.obrigacoes.departamentoId })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(
      and(
        eq(t.demandaAnexos.id, Number(id)),
        eq(t.demandas.empresaId, p.empresaId),
        eq(t.demandas.escritorioId, p.escritorioId),
        eq(t.demandaAnexos.envioStatus, "enviado"),
        sql`(NOT EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${p.contatoId})
             OR EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${p.contatoId} AND cd.departamento_id = ${t.obrigacoes.departamentoId}))`,
      ),
    )
    .limit(1);
  if (!a) return new Response("Não encontrado", { status: 404 });
  let conteudo: Buffer;
  try {
    conteudo = await readFile(caminhoAbsoluto(a.caminho));
  } catch {
    return new Response("Arquivo não está mais disponível", { status: 410 });
  }
  if (!a.lidoEm) {
    await db.update(t.demandaAnexos).set({ lidoEm: new Date() }).where(and(eq(t.demandaAnexos.id, a.id), isNull(t.demandaAnexos.lidoEm)));
    await db.insert(t.demandaEventos).values({ demandaId: a.demandaId, usuarioId: null, acao: "anexo_lido", detalhe: { arquivo: a.nome, contato: p.nome, via: "portal" } });
  }
  return new Response(new Uint8Array(conteudo), {
    headers: {
      "Content-Type": a.mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
