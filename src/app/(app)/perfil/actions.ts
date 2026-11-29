"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { cifrar, decifrar } from "@/lib/cifra";
import { registrarLog } from "@/lib/log-usuario";
import { novoSegredo, uriTotp, verificarTotp } from "@/lib/totp";

export type Estado = { ok?: boolean; msg?: string; segredo?: string; uri?: string } | null;

async function eu(id: number) {
  const [u] = await db.select().from(t.usuarios).where(eq(t.usuarios.id, id)).limit(1);
  return u;
}

/** Gera a chave e mostra para cadastrar no aplicativo. Só vale depois de confirmar um código. */
export async function iniciar2fa(): Promise<Estado> {
  const s = await exigirSessao();
  const u = await eu(s.userId);
  if (u.totpAtivo) return { msg: "A verificação em duas etapas já está ativa." };
  const segredo = novoSegredo();
  await db.update(t.usuarios).set({ totpSegredo: cifrar(segredo), totpAtivo: false }).where(eq(t.usuarios.id, s.userId));
  return { ok: true, segredo, uri: uriTotp(segredo, u.email) };
}

export async function confirmar2fa(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const u = await eu(s.userId);
  if (!u.totpSegredo) return { msg: "Gere a chave primeiro." };
  if (!verificarTotp(decifrar(u.totpSegredo), String(form.get("codigo") ?? ""))) return { msg: "Código incorreto. Confira se o relógio do celular está certo e use o código atual." };
  await db.update(t.usuarios).set({ totpAtivo: true }).where(eq(t.usuarios.id, s.userId));
  await registrarLog({ escritorioId: s.escritorioId, usuarioId: s.userId, login: u.email, acao: "2fa_ativado" });
  revalidatePath("/perfil");
  return { ok: true, msg: "Verificação em duas etapas ativada. O próximo login vai pedir o código." };
}

export async function desativar2fa(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const u = await eu(s.userId);
  if (!u.totpAtivo || !u.totpSegredo) return { msg: "Não está ativa." };
  if (!verificarTotp(decifrar(u.totpSegredo), String(form.get("codigo") ?? ""))) return { msg: "Código incorreto." };
  await db.update(t.usuarios).set({ totpAtivo: false, totpSegredo: null }).where(eq(t.usuarios.id, s.userId));
  await registrarLog({ escritorioId: s.escritorioId, usuarioId: s.userId, login: u.email, acao: "2fa_desativado", detalhe: "pelo próprio usuário" });
  revalidatePath("/perfil");
  return { ok: true, msg: "Verificação em duas etapas desativada." };
}

export async function salvarEmailEnvio(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const g = (k: string) => String(form.get(k) ?? "").trim();
  if (form.get("limpar") === "1") {
    await db.update(t.usuarios).set({ smtpHost: null, smtpPorta: null, smtpUsuario: null, smtpSenha: null }).where(eq(t.usuarios.id, s.userId));
    revalidatePath("/perfil");
    return { ok: true, msg: "Voltou a usar o e-mail padrão do escritório." };
  }
  const host = g("smtpHost"), usuario = g("smtpUsuario"), senha = String(form.get("smtpSenha") ?? "");
  const porta = Number(g("smtpPorta")) || 587;
  const cco = g("emailCco");
  if (cco && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cco)) return { msg: "E-mail da cópia oculta inválido." };
  const valores: Partial<typeof t.usuarios.$inferInsert> = { emailAssinatura: g("emailAssinatura").slice(0, 2000) || null, emailCco: cco || null };
  if (host || usuario) {
    if (!host || !/^[a-z0-9.-]+$/i.test(host)) return { msg: "Servidor SMTP inválido (ex.: smtp.gmail.com)." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuario)) return { msg: "Usuário SMTP deve ser o e-mail da conta." };
    if (porta < 1 || porta > 65535) return { msg: "Porta inválida." };
    const u = await eu(s.userId);
    if (!senha && !u.smtpSenha) return { msg: "Informe a senha (no Gmail, uma senha de app)." };
    Object.assign(valores, { smtpHost: host, smtpPorta: porta, smtpUsuario: usuario, ...(senha ? { smtpSenha: cifrar(senha) } : {}) });
  }
  await db.update(t.usuarios).set(valores).where(eq(t.usuarios.id, s.userId));
  revalidatePath("/perfil");
  return { ok: true, msg: "Configuração de envio salva." };
}
