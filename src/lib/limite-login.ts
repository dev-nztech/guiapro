import { and, count, desc, eq, gt, inArray } from "drizzle-orm";
import { db, t } from "@/db";

/**
 * Proteção contra força bruta no login do escritório (senha e código 2FA).
 * Conta as falhas gravadas em usuario_logs — vale para todos os processos/containers,
 * sobrevive a reinício e não precisa de Redis.
 *
 * - por login: LIMITE_LOGIN falhas em JANELA_MIN minutos (desde o último login certo) bloqueiam esse login;
 * - por IP: LIMITE_IP falhas em JANELA_MIN minutos bloqueiam o IP para qualquer login
 *   (pega quem testa uma senha comum em muitos logins).
 * Tentativas durante o bloqueio também contam, então quem insiste continua bloqueado.
 */
export const LIMITE_LOGIN = 8;
export const LIMITE_IP = 40;
export const JANELA_MIN = 15;

const falhas = ["login_falhou", "codigo_2fa_falhou"] as const;

export function bloqueado(falhasLogin: number, falhasIp: number): boolean {
  return falhasLogin >= LIMITE_LOGIN || falhasIp >= LIMITE_IP;
}

export async function loginBloqueado(login: string, ip: string, agora = new Date()): Promise<boolean> {
  try {
    let desde = new Date(agora.getTime() - JANELA_MIN * 60_000);
    const [ok] = await db
      .select({ em: t.usuarioLogs.createdAt })
      .from(t.usuarioLogs)
      .where(and(eq(t.usuarioLogs.login, login), eq(t.usuarioLogs.acao, "login"), gt(t.usuarioLogs.createdAt, desde)))
      .orderBy(desc(t.usuarioLogs.createdAt))
      .limit(1);
    if (ok?.em && ok.em > desde) desde = ok.em;
    const [[porLogin], [porIp]] = await Promise.all([
      db.select({ n: count() }).from(t.usuarioLogs).where(and(eq(t.usuarioLogs.login, login), inArray(t.usuarioLogs.acao, [...falhas]), gt(t.usuarioLogs.createdAt, desde))),
      ip === "local"
        ? Promise.resolve([{ n: 0 }])
        : db.select({ n: count() }).from(t.usuarioLogs).where(and(eq(t.usuarioLogs.ip, ip), inArray(t.usuarioLogs.acao, [...falhas]), gt(t.usuarioLogs.createdAt, new Date(agora.getTime() - JANELA_MIN * 60_000)))),
    ]);
    return bloqueado(Number(porLogin?.n ?? 0), Number(porIp?.n ?? 0));
  } catch {
    return false; // banco fora do ar: o próprio login vai falhar adiante
  }
}
