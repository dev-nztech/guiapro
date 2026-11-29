import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";
import { resolverPermissoes } from "@/lib/permissoes";

const campos = {
  id: t.usuarios.id,
  nome: t.usuarios.nome,
  login: t.usuarios.email,
  papel: t.usuarios.papel,
  tipo: t.usuarios.tipo,
  podeDispensar: t.usuarios.podeDispensar,
  permissoes: t.usuarios.permissoes,
  ativo: t.usuarios.ativo,
  ultimoAcesso: t.usuarios.ultimoAcesso,
  ultimoIp: t.usuarios.ultimoIp,
  acessoDias: t.usuarios.acessoDias,
  acessoInicio: t.usuarios.acessoInicio,
  acessoFim: t.usuarios.acessoFim,
  totpAtivo: t.usuarios.totpAtivo,
};

export function listarUsuarios(s: Sessao) {
  return db.select(campos).from(t.usuarios).where(eq(t.usuarios.escritorioId, s.escritorioId)).orderBy(asc(t.usuarios.nome));
}

export async function obterUsuario(s: Sessao, id: number) {
  const [u] = await db
    .select(campos)
    .from(t.usuarios)
    .where(and(eq(t.usuarios.id, id), eq(t.usuarios.escritorioId, s.escritorioId)))
    .limit(1);
  if (!u) return null;
  const restricoes = await db.select({ tipo: t.usuarioRestricoes.tipo, valor: t.usuarioRestricoes.valor }).from(t.usuarioRestricoes).where(eq(t.usuarioRestricoes.usuarioId, id));
  return { ...u, restricoes, perm: resolverPermissoes("colaborador", u.tipo, u.permissoes) };
}

/** Opções para os filtros forçados: departamentos, grupos de empresas e tags. */
export async function opcoesRestricao(s: Sessao) {
  const [departamentos, grupos, tags] = await Promise.all([
    db.select({ id: t.departamentos.id, nome: t.departamentos.nome }).from(t.departamentos).where(eq(t.departamentos.escritorioId, s.escritorioId)).orderBy(asc(t.departamentos.nome)),
    db.selectDistinct({ grupo: t.empresas.grupo }).from(t.empresas).where(eq(t.empresas.escritorioId, s.escritorioId)).orderBy(asc(t.empresas.grupo)),
    db.select({ id: t.tags.id, nome: t.tags.nome }).from(t.tags).where(eq(t.tags.escritorioId, s.escritorioId)).orderBy(asc(t.tags.nome)),
  ]);
  return { departamentos, grupos: grupos.map((g) => g.grupo), tags };
}

export function logsDoUsuario(s: Sessao, id: number) {
  return db
    .select({ id: t.usuarioLogs.id, acao: t.usuarioLogs.acao, ip: t.usuarioLogs.ip, detalhe: t.usuarioLogs.detalhe, createdAt: t.usuarioLogs.createdAt })
    .from(t.usuarioLogs)
    .where(and(eq(t.usuarioLogs.usuarioId, id), eq(t.usuarioLogs.escritorioId, s.escritorioId)))
    .orderBy(desc(t.usuarioLogs.id))
    .limit(100);
}

/** Últimas ações do usuário nas demandas, processos e empresas. */
export async function acoesDoUsuario(s: Sessao, id: number) {
  const [dem, proc, emp] = await Promise.all([
    db.select({ quando: t.demandaEventos.createdAt, acao: t.demandaEventos.acao, alvo: sql<string>`CONCAT(${t.obrigacoes.nome}, ' · ', ${t.empresas.razaoSocial})`, link: sql<string>`CONCAT('/entregas/', ${t.demandas.id})` })
      .from(t.demandaEventos).innerJoin(t.demandas, eq(t.demandas.id, t.demandaEventos.demandaId)).innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId)).innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
      .where(and(eq(t.demandaEventos.usuarioId, id), eq(t.demandas.escritorioId, s.escritorioId))).orderBy(desc(t.demandaEventos.id)).limit(60),
    db.select({ quando: t.processoEventos.createdAt, acao: t.processoEventos.acao, alvo: t.processos.nome, link: sql<string>`CONCAT('/processos/', ${t.processos.id})` })
      .from(t.processoEventos).innerJoin(t.processos, eq(t.processos.id, t.processoEventos.processoId))
      .where(and(eq(t.processoEventos.usuarioId, id), eq(t.processos.escritorioId, s.escritorioId))).orderBy(desc(t.processoEventos.id)).limit(40),
    db.select({ quando: t.empresaEventos.createdAt, acao: t.empresaEventos.acao, alvo: t.empresas.razaoSocial, link: sql<string>`CONCAT('/empresas/', ${t.empresas.id})` })
      .from(t.empresaEventos).innerJoin(t.empresas, eq(t.empresas.id, t.empresaEventos.empresaId))
      .where(and(eq(t.empresaEventos.usuarioId, id), eq(t.empresas.escritorioId, s.escritorioId))).orderBy(desc(t.empresaEventos.id)).limit(40),
  ]);
  return [...dem.map((x) => ({ ...x, area: "Demanda" })), ...proc.map((x) => ({ ...x, area: "Processo" })), ...emp.map((x) => ({ ...x, area: "Empresa" }))]
    .sort((a, b) => b.quando.getTime() - a.quando.getTime())
    .slice(0, 80);
}
