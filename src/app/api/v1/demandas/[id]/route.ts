import { and, desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, erroApi, json } from "@/lib/api-token";
import { camposDemanda } from "@/lib/api-campos";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const id = Number((await params).id);
  const [d] = await db
    .select({ ...camposDemanda, comentario_interno: t.demandas.comentarioInterno, justificativa: t.demandas.justificativa })
    .from(t.demandas)
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.demandas.responsavelId))
    .where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, ctx.escritorioId)));
  if (!d) return erroApi(404, "Demanda não encontrada.");
  const anexos = await db
    .select({ id: t.demandaAnexos.id, nome: t.demandaAnexos.nomeOriginal, tamanho_bytes: t.demandaAnexos.tamanhoBytes, vencimento: t.demandaAnexos.vencimento, envio_status: t.demandaAnexos.envioStatus, enviado_em: t.demandaAnexos.enviadoEm, lido_em: t.demandaAnexos.lidoEm })
    .from(t.demandaAnexos)
    .where(eq(t.demandaAnexos.demandaId, id))
    .orderBy(desc(t.demandaAnexos.id));
  return json({ ...d, anexos });
}
