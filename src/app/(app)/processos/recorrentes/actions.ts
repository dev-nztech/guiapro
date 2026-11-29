"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { frequenciasRecorrencia } from "@/db/schema";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string> } | null;

export async function salvarRecorrente(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const empresaIds = [...new Set(form.getAll("empresaId").map(Number).filter(Boolean))];
  const modeloId = Number(form.get("modeloId"));
  const gestorId = Number(form.get("gestorId")) || null;
  const frequencia = String(form.get("frequencia")) as (typeof frequenciasRecorrencia)[number];
  const proximaData = String(form.get("proximaData") ?? "");
  const erros: Record<string, string> = {};
  if (!empresaIds.length) erros.empresaId = "Escolha ao menos uma empresa";
  if (!modeloId) erros.modeloId = "Escolha o modelo";
  if (!frequenciasRecorrencia.includes(frequencia)) erros.frequencia = "Escolha a frequência";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(proximaData)) erros.proximaData = "Informe a data do primeiro início";
  if (Object.keys(erros).length) return { erros };

  const [m] = await db.select({ id: t.processoModelos.id }).from(t.processoModelos).where(and(eq(t.processoModelos.id, modeloId), eq(t.processoModelos.escritorioId, s.escritorioId)));
  if (!m) return { msg: "Modelo inválido." };
  if (gestorId) {
    const [u] = await db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(eq(t.usuarios.id, gestorId), eq(t.usuarios.escritorioId, s.escritorioId)));
    if (!u) return { msg: "Gestor inválido." };
  }
  const empresas = await db.select({ id: t.empresas.id }).from(t.empresas).where(eq(t.empresas.escritorioId, s.escritorioId));
  const validas = empresaIds.filter((id) => empresas.some((e) => e.id === id));
  if (!validas.length) return { msg: "Empresa inválida." };
  await db.insert(t.processosRecorrentes).values(validas.map((empresaId) => ({ escritorioId: s.escritorioId, empresaId, modeloId, gestorId, frequencia, proximaData })));
  revalidatePath("/processos/recorrentes");
  return { ok: true, msg: `${validas.length} recorrência(s) criada(s). Os processos começam na data escolhida.` };
}

export async function alternarRecorrente(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const id = Number(form.get("id"));
  const acao = String(form.get("acao"));
  const cond = and(eq(t.processosRecorrentes.id, id), eq(t.processosRecorrentes.escritorioId, s.escritorioId));
  if (acao === "excluir") await db.delete(t.processosRecorrentes).where(cond);
  else await db.update(t.processosRecorrentes).set({ ativo: acao === "ativar" }).where(cond);
  revalidatePath("/processos/recorrentes");
  return { ok: true };
}
