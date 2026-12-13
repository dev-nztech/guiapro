import "server-only";
import { count } from "drizzle-orm";
import { db, t } from "@/db";
import { acessoInstalacao, MENSAGEM_INSTALACAO, type MotivoInstalacao } from "@/lib/instalacao";
import type { Sessao } from "./sessao";

/** Pode usar backup/armazenamento (ver src/lib/instalacao.ts)? Devolve o motivo e, se não puder, a mensagem. */
export async function verificarInstalacao(s: Sessao): Promise<{ motivo: MotivoInstalacao; msg: string | null }> {
  const [{ n }] = await db.select({ n: count() }).from(t.escritorios);
  const motivo = acessoInstalacao({ papel: s.papel, configuracoes: s.perm.configuracoes }, Number(n));
  return { motivo, msg: motivo === "ok" ? null : MENSAGEM_INSTALACAO[motivo] };
}
