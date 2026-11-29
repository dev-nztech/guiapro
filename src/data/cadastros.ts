import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

export function listarDepartamentos(s: Sessao) {
  return db
    .select({ id: t.departamentos.id, nome: t.departamentos.nome, paiId: t.departamentos.paiId, responsavelPadraoId: t.departamentos.responsavelPadraoId })
    .from(t.departamentos)
    .where(eq(t.departamentos.escritorioId, s.escritorioId))
    .orderBy(asc(t.departamentos.nome));
}

export function listarUsuariosAtivos(s: Sessao) {
  return db
    .select({ id: t.usuarios.id, nome: t.usuarios.nome })
    .from(t.usuarios)
    .where(and(eq(t.usuarios.escritorioId, s.escritorioId), eq(t.usuarios.ativo, true)))
    .orderBy(asc(t.usuarios.nome));
}

export function listarRegimes(s: Sessao) {
  return db
    .select({ id: t.regimesTributarios.id, nome: t.regimesTributarios.nome })
    .from(t.regimesTributarios)
    .where(and(eq(t.regimesTributarios.escritorioId, s.escritorioId), eq(t.regimesTributarios.ativo, true)))
    .orderBy(asc(t.regimesTributarios.nome));
}
