"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { ROTINAS } from "@/lib/rotinas";

export type Estado = { ok?: boolean; msg?: string } | null;

const PRAZOS: Record<string, number> = { "4h": 4, "24h": 24, "3d": 72, "7d": 168 };

function atualizar() {
  revalidatePath("/rotinas");
  revalidatePath("/", "layout");
}

/** "Rodar agora": só registra o pedido. O vigia (contêiner rotinas, a cada minuto) executa. */
export async function pedirExecucao(_p: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const rotina = String(fd.get("rotina"));
  if (!ROTINAS[rotina]) return { msg: "Rotina desconhecida." };
  const [ja] = await db.select({ id: t.rotinasPedidos.id }).from(t.rotinasPedidos).where(and(eq(t.rotinasPedidos.rotina, rotina), eq(t.rotinasPedidos.status, "pendente"))).limit(1);
  if (ja) return { msg: "Já existe um pedido desta rotina aguardando o vigia." };
  await db.insert(t.rotinasPedidos).values({ rotina, pedidoPor: s.userId });
  atualizar();
  return { ok: true, msg: "Pedido registrado: começa em até 1 minuto. O resultado aparece no histórico." };
}

export async function cancelarPedido(_p: Estado, fd: FormData): Promise<Estado> {
  await exigirPermissao((p) => p.configuracoes);
  const id = Number(fd.get("id"));
  await db.update(t.rotinasPedidos).set({ status: "cancelado" }).where(and(eq(t.rotinasPedidos.id, id), eq(t.rotinasPedidos.status, "pendente")));
  atualizar();
  return { ok: true, msg: "Pedido cancelado." };
}

/** Pausa com motivo e prazo obrigatórios; retoma sozinha no fim do prazo. */
export async function pausarRotina(_p: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const rotina = String(fd.get("rotina"));
  const motivo = String(fd.get("motivo") ?? "").trim().slice(0, 255);
  const horas = PRAZOS[String(fd.get("prazo"))];
  if (!ROTINAS[rotina]) return { msg: "Rotina desconhecida." };
  if (motivo.length < 5) return { msg: "Escreva o motivo da pausa (fica visível para os outros administradores)." };
  if (!horas) return { msg: "Escolha por quanto tempo." };
  if (rotina === "backup" && fd.get("confirmaBackup") !== "on") return { msg: "Pausar o backup deixa o sistema sem cópia de segurança: marque a confirmação." };
  const ate = new Date(Date.now() + horas * 3_600_000);
  await db.insert(t.rotinasPausas).values({ rotina, pausadaPor: s.userId, ate, motivo }).onDuplicateKeyUpdate({ set: { pausadaPor: s.userId, pausadaEm: new Date(), ate, motivo } });
  atualizar();
  return { ok: true, msg: `Pausada até ${ate.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}.` };
}

export async function retomarRotina(_p: Estado, fd: FormData): Promise<Estado> {
  await exigirPermissao((p) => p.configuracoes);
  await db.delete(t.rotinasPausas).where(eq(t.rotinasPausas.rotina, String(fd.get("rotina"))));
  atualizar();
  return { ok: true, msg: "Rotina retomada." };
}

export async function salvarAvisos(_p: Estado, fd: FormData): Promise<Estado> {
  await exigirPermissao((p) => p.configuracoes);
  const brutos = String(fd.get("emails") ?? "").split(/[;,\s]+/).filter(Boolean);
  const invalidos = brutos.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (invalidos.length) return { msg: `E-mail inválido: ${invalidos.join(", ")}` };
  const emails = [...new Set(brutos)].join(", ").slice(0, 500) || null;
  await db
    .insert(t.rotinasConfig)
    .values({ id: 1, alertaEmails: emails, alertaErro: fd.get("erro") === "on", alertaAtraso: fd.get("atraso") === "on" })
    .onDuplicateKeyUpdate({ set: { alertaEmails: emails, alertaErro: fd.get("erro") === "on", alertaAtraso: fd.get("atraso") === "on" } });
  atualizar();
  return { ok: true, msg: emails ? "Avisos salvos." : "Avisos salvos. Sem e-mails aqui, vale a variável ALERTA_EMAIL do servidor." };
}
