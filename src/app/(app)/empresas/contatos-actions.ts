"use server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { normalizarTelefone } from "@/lib/telefone";

export type EstadoContato = { ok?: boolean; erros?: Record<string, string>; msg?: string } | null;

async function empresaDoEscritorio(escritorioId: number, empresaId: number) {
  const [e] = await db
    .select({ id: t.empresas.id })
    .from(t.empresas)
    .where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, escritorioId)))
    .limit(1);
  return Boolean(e);
}

const contatoSchema = z.object({
  empresaId: z.coerce.number().int().positive(),
  nome: z.string().trim().min(2, "Informe o nome").max(120),
  cargo: z.string().trim().max(80).optional(),
  telefone: z.string().trim().max(20).optional(),
  email: z.union([z.string().trim().toLowerCase().email("E-mail inválido").max(190), z.literal("")]).optional(),
  recebeGuias: z.preprocess((v) => v === "on", z.boolean()),
  whatsapp: z.string().trim().max(20).optional(),
  recebeWhatsapp: z.preprocess((v) => v === "on", z.boolean()),
});

export async function adicionarContato(_p: EstadoContato, form: FormData): Promise<EstadoContato> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const p = contatoSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (!(await empresaDoEscritorio(s.escritorioId, p.data.empresaId))) return { msg: "Empresa não encontrada." };
  if (p.data.recebeGuias && !p.data.email) return { erros: { email: "Para receber guias, informe o e-mail." } };
  const whatsapp = p.data.whatsapp ? normalizarTelefone(p.data.whatsapp) : null;
  if (p.data.whatsapp && !whatsapp) return { erros: { whatsapp: "Celular com DDD, ex.: (14) 99999-9999" } };
  if (p.data.recebeWhatsapp && !whatsapp) return { erros: { whatsapp: "Para receber pelo WhatsApp, informe o celular." } };
  const deptos = form.getAll("departamentos").map(Number).filter(Boolean);
  const validos = deptos.length
    ? (await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(inArray(t.departamentos.id, deptos), eq(t.departamentos.escritorioId, s.escritorioId)))).map((d) => d.id)
    : [];
  await db.transaction(async (tx) => {
    const [res] = await tx.insert(t.contatos).values({
      empresaId: p.data.empresaId,
      nome: p.data.nome,
      cargo: p.data.cargo || null,
      telefone: p.data.telefone || null,
      email: p.data.email || null,
      recebeGuias: p.data.recebeGuias,
      whatsapp,
      recebeWhatsapp: p.data.recebeWhatsapp,
    });
    const contatoId = (res as unknown as { insertId: number }).insertId;
    if (validos.length) await tx.insert(t.contatoDepartamentos).values(validos.map((departamentoId) => ({ contatoId, departamentoId })));
    await tx.insert(t.empresaEventos).values({ empresaId: p.data.empresaId, usuarioId: s.userId, acao: "contato_incluido", detalhe: { nome: p.data.nome } });
  });
  revalidatePath(`/empresas/${p.data.empresaId}`);
  return { ok: true };
}

export async function removerContato(empresaId: number, contatoId: number) {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  if (!(await empresaDoEscritorio(s.escritorioId, empresaId))) return;
  const [c] = await db.select({ nome: t.contatos.nome }).from(t.contatos).where(and(eq(t.contatos.id, contatoId), eq(t.contatos.empresaId, empresaId)));
  await db.delete(t.contatos).where(and(eq(t.contatos.id, contatoId), eq(t.contatos.empresaId, empresaId)));
  if (c) await db.insert(t.empresaEventos).values({ empresaId, usuarioId: s.userId, acao: "contato_removido", detalhe: { nome: c.nome } });
  revalidatePath(`/empresas/${empresaId}`);
}

export async function alternarRecebeGuias(empresaId: number, contatoId: number, valor: boolean) {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  if (!(await empresaDoEscritorio(s.escritorioId, empresaId))) return;
  await db.update(t.contatos).set({ recebeGuias: valor }).where(and(eq(t.contatos.id, contatoId), eq(t.contatos.empresaId, empresaId)));
  revalidatePath(`/empresas/${empresaId}`);
}

export async function alternarRecebeWhatsapp(empresaId: number, contatoId: number, valor: boolean) {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  if (!(await empresaDoEscritorio(s.escritorioId, empresaId))) return;
  await db.update(t.contatos).set({ recebeWhatsapp: valor }).where(and(eq(t.contatos.id, contatoId), eq(t.contatos.empresaId, empresaId)));
  revalidatePath(`/empresas/${empresaId}`);
}

/** Gera uma senha nova para o portal e libera o acesso. A senha só aparece uma vez, para repassar ao cliente. */
export async function liberarPortal(empresaId: number, contatoId: number): Promise<{ ok: boolean; msg: string; senha?: string }> {
  const s = await exigirPermissao((p) => p.empresas >= 2 || p.solicitacoes >= 2);
  const [c] = await db
    .select({ id: t.contatos.id, email: t.contatos.email })
    .from(t.contatos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .where(and(eq(t.contatos.id, contatoId), eq(t.contatos.empresaId, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!c) return { ok: false, msg: "Contato não encontrado." };
  if (!c.email) return { ok: false, msg: "Cadastre o e-mail do contato antes: ele é o login do portal." };
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const senha = Array.from({ length: 10 }, () => letras[randomInt(letras.length)]).join("");
  await db
    .update(t.contatos)
    .set({ portalAtivo: true, portalSenhaHash: await bcrypt.hash(senha, 10), portalFalhas: 0, portalBloqueadoAte: null })
    .where(eq(t.contatos.id, c.id));
  await db.delete(t.portalSessoes).where(eq(t.portalSessoes.contatoId, c.id));
  revalidatePath(`/empresas/${empresaId}`);
  return { ok: true, msg: "Acesso liberado.", senha };
}

export async function bloquearPortal(empresaId: number, contatoId: number) {
  const s = await exigirPermissao((p) => p.empresas >= 2 || p.solicitacoes >= 2);
  const [c] = await db
    .select({ id: t.contatos.id })
    .from(t.contatos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .where(and(eq(t.contatos.id, contatoId), eq(t.contatos.empresaId, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!c) return;
  await db.update(t.contatos).set({ portalAtivo: false }).where(eq(t.contatos.id, c.id));
  await db.delete(t.portalSessoes).where(eq(t.portalSessoes.contatoId, c.id));
  revalidatePath(`/empresas/${empresaId}`);
}
