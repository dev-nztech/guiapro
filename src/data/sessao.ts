import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, t } from "@/db";
import { dentroDaJanela } from "@/lib/acesso";
import { resolverPermissoes, type Permissoes, type TipoUsuario } from "@/lib/permissoes";

export interface Sessao {
  userId: number;
  escritorioId: number;
  nome: string;
  papel: "admin" | "colaborador";
  tipo: TipoUsuario;
  podeDispensar: "nao" | "sim" | "sim_justificativa" | "massa";
  perm: Permissoes;
  /** filtros forçados (vazios = sem restrição) */
  restr: { departamentos: number[]; grupos: string[]; tags: number[] };
}

/**
 * Toda função da camada de dados começa aqui. Lê o usuário do banco a cada requisição
 * (uma consulta, com cache por requisição): permissões e inativação valem na hora, sem novo login.
 */
export const exigirSessao = cache(async (): Promise<Sessao> => {
  const s = await auth();
  const id = Number((s?.user as unknown as { id?: string } | undefined)?.id);
  if (!id) redirect("/login");
  const [u] = await db
    .select({
      id: t.usuarios.id,
      escritorioId: t.usuarios.escritorioId,
      nome: t.usuarios.nome,
      papel: t.usuarios.papel,
      tipo: t.usuarios.tipo,
      podeDispensar: t.usuarios.podeDispensar,
      permissoes: t.usuarios.permissoes,
      ativo: t.usuarios.ativo,
      acessoDias: t.usuarios.acessoDias,
      acessoInicio: t.usuarios.acessoInicio,
      acessoFim: t.usuarios.acessoFim,
    })
    .from(t.usuarios)
    .where(eq(t.usuarios.id, id))
    .limit(1);
  if (!u || !u.ativo) redirect("/login");
  // horário de acesso: vale também para quem já estava logado (admin não tem restrição)
  if (u.papel !== "admin" && !dentroDaJanela({ dias: u.acessoDias, inicio: u.acessoInicio, fim: u.acessoFim })) redirect("/fora-do-horario");
  const rs = await db.select({ tipo: t.usuarioRestricoes.tipo, valor: t.usuarioRestricoes.valor }).from(t.usuarioRestricoes).where(eq(t.usuarioRestricoes.usuarioId, u.id));
  const restr = {
    departamentos: u.papel === "admin" ? [] : rs.filter((r) => r.tipo === "departamento").map((r) => Number(r.valor)),
    grupos: u.papel === "admin" ? [] : rs.filter((r) => r.tipo === "grupo").map((r) => r.valor),
    tags: u.papel === "admin" ? [] : rs.filter((r) => r.tipo === "tag").map((r) => Number(r.valor)),
  };
  return {
    restr,
    userId: u.id,
    escritorioId: u.escritorioId,
    nome: u.nome,
    papel: u.papel,
    tipo: u.tipo,
    podeDispensar: u.podeDispensar,
    perm: resolverPermissoes(u.papel, u.tipo, u.permissoes),
  };
});

export class SemPermissao extends Error {
  constructor(msg = "Você não tem permissão para isso.") {
    super(msg);
  }
}

/** Exige uma permissão. Ex.: exigirPermissao((p) => p.obrigacoes >= 4) */
export async function exigirPermissao(teste: (p: Permissoes, s: Sessao) => boolean, msg?: string): Promise<Sessao> {
  const s = await exigirSessao();
  // página ou ação sem permissão: leva para uma tela explicativa (em vez de erro genérico)
  if (!teste(s.perm, s)) redirect(`/sem-acesso${msg ? `?m=${encodeURIComponent(msg)}` : ""}`);
  return s;
}

export async function exigirAdmin(): Promise<Sessao> {
  return exigirPermissao((p) => p.usuarios && p.configuracoes, "Apenas administradores podem fazer isso.");
}

/** Data de hoje no fuso do escritório, "YYYY-MM-DD". */
export function hojeIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}
