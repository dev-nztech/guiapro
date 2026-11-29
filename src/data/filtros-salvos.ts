import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

export function filtrosSalvos(s: Sessao, tela: string) {
  return db
    .select({ id: t.filtrosSalvos.id, nome: t.filtrosSalvos.nome, consulta: t.filtrosSalvos.consulta, noPainel: t.filtrosSalvos.noPainel })
    .from(t.filtrosSalvos)
    .where(and(eq(t.filtrosSalvos.usuarioId, s.userId), eq(t.filtrosSalvos.tela, tela)))
    .orderBy(asc(t.filtrosSalvos.nome));
}
