"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { emailValido, enviarPlanejamentos } from "@/lib/planejamento-email";

export type Estado = { ok?: boolean; msg?: string } | null;
const CARTOES = ["atrasadas", "venceHoje", "tecnicoVencido", "proximos7", "entreguesMes", "dispensadasMes", "pessoais", "tabelas"] as const;

export async function salvarPainel(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const mostrar = new Set(form.getAll("mostrar").map(String));
  const [u] = await db.select({ cfg: t.usuarios.painelConfig }).from(t.usuarios).where(eq(t.usuarios.id, s.userId));
  const atual = (u?.cfg ?? {}) as Record<string, unknown>;
  const cfg = { ...atual, ocultar: CARTOES.filter((c) => !mostrar.has(c)), planejamentoEmail: form.get("planejamentoEmail") === "on" };
  await db.update(t.usuarios).set({ painelConfig: cfg }).where(eq(t.usuarios.id, s.userId));
  revalidatePath("/painel");
  return { ok: true, msg: "Painel salvo." };
}

export async function enviarMeuPlanejamento(): Promise<Estado> {
  const s = await exigirSessao();
  const [u] = await db.select({ login: t.usuarios.email, smtp: t.usuarios.smtpUsuario }).from(t.usuarios).where(eq(t.usuarios.id, s.userId));
  if (!emailValido(u?.login) && !emailValido(u?.smtp)) return { msg: "Seu login não é um e-mail. Use um login de e-mail ou configure seu e-mail de envio em Meu perfil." };
  const r = await enviarPlanejamentos(s.escritorioId, hojeIso(), s.userId);
  return { ok: !r.aviso, msg: r.aviso ?? "Planejamento enviado para o seu e-mail." };
}
