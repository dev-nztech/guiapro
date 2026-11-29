import { db, t } from "@/db";
import type { acoesLogUsuario } from "@/db/schema";

export async function registrarLog(e: { escritorioId?: number | null; usuarioId?: number | null; login: string; acao: (typeof acoesLogUsuario)[number]; ip?: string | null; detalhe?: string }) {
  try {
    await db.insert(t.usuarioLogs).values({ escritorioId: e.escritorioId ?? null, usuarioId: e.usuarioId ?? null, login: e.login.slice(0, 190), acao: e.acao, ip: e.ip?.slice(0, 45) ?? null, detalhe: e.detalhe?.slice(0, 300) ?? null });
  } catch {
    // o log nunca impede o login
  }
}
