"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { GRUPO_PADRAO } from "@/data/grupos";

export type EstadoGrupoEmpresa = { ok?: boolean; msg?: string } | null;

const ehPadrao = (nome: string) => nome.trim().toLowerCase() === GRUPO_PADRAO.toLowerCase();

/**
 * Inclui, renomeia ou exclui um grupo de empresas. A empresa guarda o nome do grupo: renomear atualiza as empresas e
 * as restrições de usuário por grupo; excluir só é possível quando nenhuma empresa usa o grupo.
 */
export async function salvarGrupoEmpresa(_p: EstadoGrupoEmpresa, form: FormData): Promise<EstadoGrupoEmpresa> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const id = Number(form.get("id")) || null;
  const nome = String(form.get("nome") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);

  const atual = id
    ? (await db.select().from(t.empresaGrupos).where(and(eq(t.empresaGrupos.id, id), eq(t.empresaGrupos.escritorioId, s.escritorioId))).limit(1))[0]
    : undefined;
  if (id && !atual) return { msg: "Grupo não encontrado." };

  if (atual && form.get("excluir") === "1") {
    if (ehPadrao(atual.nome)) return { msg: `O grupo "${GRUPO_PADRAO}" é o padrão e não pode ser excluído.` };
    const [{ n }] = await db
      .select({ n: sql<number>`COUNT(*)` })
      .from(t.empresas)
      .where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.grupo, atual.nome)));
    if (Number(n) > 0) return { msg: `${n} empresa(s) estão neste grupo. Mude o grupo delas antes de excluir.` };
    await db.transaction(async (tx) => {
      await tx.delete(t.empresaGrupos).where(eq(t.empresaGrupos.id, atual.id));
      await tx.execute(sql`DELETE ur FROM usuario_restricoes ur JOIN usuarios u ON u.id = ur.usuario_id
        WHERE u.escritorio_id = ${s.escritorioId} AND ur.tipo = 'grupo' AND ur.valor = ${atual.nome}`);
    });
    revalidatePath("/grupos");
    return { ok: true, msg: "Grupo excluído." };
  }

  if (nome.length < 2) return { msg: "Informe o nome do grupo." };
  try {
    if (atual) {
      if (atual.nome === nome) return { ok: true, msg: "Nada mudou." };
      if (ehPadrao(atual.nome)) return { msg: `O grupo "${GRUPO_PADRAO}" é o padrão e não pode ser renomeado.` };
      await db.transaction(async (tx) => {
        await tx.update(t.empresaGrupos).set({ nome }).where(eq(t.empresaGrupos.id, atual.id));
        await tx.update(t.empresas).set({ grupo: nome }).where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.grupo, atual.nome)));
        await tx.execute(sql`UPDATE usuario_restricoes ur JOIN usuarios u ON u.id = ur.usuario_id SET ur.valor = ${nome}
          WHERE u.escritorio_id = ${s.escritorioId} AND ur.tipo = 'grupo' AND ur.valor = ${atual.nome}`);
      });
    } else {
      await db.insert(t.empresaGrupos).values({ escritorioId: s.escritorioId, nome });
    }
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { msg: "Já existe um grupo com esse nome." };
    throw e;
  }
  revalidatePath("/grupos");
  revalidatePath("/empresas");
  return { ok: true, msg: "Grupo salvo." };
}
