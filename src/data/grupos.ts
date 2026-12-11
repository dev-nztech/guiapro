import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

/** Grupo padrão de empresa: sempre existe (mesmo se faltar na tabela), não pode ser renomeado nem excluído. */
export const GRUPO_PADRAO = "Geral";

/** Grupos de empresas do escritório, com quantas empresas usam cada um. "Geral" sempre aparece. */
export async function listarGruposEmpresa(s: Sessao): Promise<{ id: number | null; nome: string; n: number }[]> {
  const [grupos, usos] = await Promise.all([
    db.select({ id: t.empresaGrupos.id, nome: t.empresaGrupos.nome }).from(t.empresaGrupos).where(eq(t.empresaGrupos.escritorioId, s.escritorioId)).orderBy(asc(t.empresaGrupos.nome)),
    db.select({ grupo: t.empresas.grupo, n: sql<number>`COUNT(*)` }).from(t.empresas).where(eq(t.empresas.escritorioId, s.escritorioId)).groupBy(t.empresas.grupo),
  ]);
  const chave = (x: string) => x.trim().toLowerCase();
  const conta = new Map(usos.map((u) => [chave(u.grupo), Number(u.n)]));
  const r: { id: number | null; nome: string; n: number }[] = grupos.map((g) => ({ ...g, n: conta.get(chave(g.nome)) ?? 0 }));
  if (!r.some((g) => chave(g.nome) === chave(GRUPO_PADRAO))) r.unshift({ id: null, nome: GRUPO_PADRAO, n: conta.get(chave(GRUPO_PADRAO)) ?? 0 });
  return r;
}

/** Só os nomes, para listas de escolha (Geral primeiro). */
export async function nomesGruposEmpresa(s: Sessao): Promise<string[]> {
  const g = (await listarGruposEmpresa(s)).map((x) => x.nome);
  return [GRUPO_PADRAO, ...g.filter((n) => n.toLowerCase() !== GRUPO_PADRAO.toLowerCase())];
}
