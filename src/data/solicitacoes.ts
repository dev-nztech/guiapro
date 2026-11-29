import "server-only";
import { and, asc, count, desc, eq, gte, inArray, like, lte, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

export type StatusSolicitacao = "aberta" | "em_andamento" | "aguardando_cliente" | "finalizada";
export const STATUS_SOLICITACAO: StatusSolicitacao[] = ["aberta", "em_andamento", "aguardando_cliente", "finalizada"];
export const rotuloStatusSol: Record<StatusSolicitacao, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  aguardando_cliente: "Aguardando cliente",
  finalizada: "Finalizada",
};

/** Nível 1: as que é responsável ou abriu. */
export function condVisSol(s: Sessao): SQL | undefined {
  if (s.perm.solicitacoes >= 2) return undefined;
  return or(
    eq(t.solicitacoes.responsavelId, s.userId),
    eq(t.solicitacoes.abertaPorUsuario, s.userId),
    sql`${t.solicitacoes.departamentoId} IN (SELECT departamento_id FROM departamento_gestores WHERE usuario_id = ${s.userId})`,
  );
}

export interface FiltrosSol {
  q?: string;
  status: StatusSolicitacao[];
  departamentoId?: number;
  responsavelId?: number;
  tagId?: number;
  origem?: "interna" | "cliente";
  naoLidas?: boolean;
  abertaDe?: string;
  abertaAte?: string;
  pagina?: number;
}

export const POR_PAGINA_SOL = 50;

export function filtrosSol(sp: Record<string, string | string[] | undefined>): FiltrosSol {
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const st = (Array.isArray(sp.status) ? sp.status : sp.status ? [sp.status] : []).filter((x): x is StatusSolicitacao => STATUS_SOLICITACAO.includes(x as StatusSolicitacao));
  const data = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const origem = um("origem");
  return {
    q: um("q")?.trim() || undefined,
    status: st.length ? st : ["aberta", "em_andamento", "aguardando_cliente"],
    departamentoId: Number(um("depto")) || undefined,
    responsavelId: Number(um("resp")) || undefined,
    tagId: Number(um("tag")) || undefined,
    origem: origem === "interna" || origem === "cliente" ? origem : undefined,
    naoLidas: um("naoLidas") === "1",
    abertaDe: data(um("de")),
    abertaAte: data(um("ate")),
    pagina: Number(um("p")) || 1,
  };
}

export async function listarSolicitacoes(s: Sessao, f: FiltrosSol, limite = POR_PAGINA_SOL) {
  const resp = alias(t.usuarios, "resp");
  const c: (SQL | undefined)[] = [eq(t.solicitacoes.escritorioId, s.escritorioId), condVisSol(s), inArray(t.solicitacoes.status, f.status)];
  if (f.q) c.push(or(like(t.solicitacoes.assunto, `%${f.q}%`), like(t.empresas.razaoSocial, `%${f.q}%`), eq(t.solicitacoes.id, Number(f.q.replace(/\D/g, "")) || -1)));
  if (f.departamentoId) c.push(eq(t.solicitacoes.departamentoId, f.departamentoId));
  if (f.responsavelId) c.push(eq(t.solicitacoes.responsavelId, f.responsavelId));
  if (f.origem) c.push(eq(t.solicitacoes.origem, f.origem));
  if (f.naoLidas) c.push(eq(t.solicitacoes.naoLidaEscritorio, true));
  if (f.tagId) c.push(sql`EXISTS (SELECT 1 FROM empresa_tags et WHERE et.empresa_id = ${t.solicitacoes.empresaId} AND et.tag_id = ${f.tagId})`);
  if (f.abertaDe) c.push(gte(sql`DATE(CONVERT_TZ(${t.solicitacoes.createdAt}, '+00:00', '-03:00'))`, f.abertaDe));
  if (f.abertaAte) c.push(lte(sql`DATE(CONVERT_TZ(${t.solicitacoes.createdAt}, '+00:00', '-03:00'))`, f.abertaAte));
  const where = and(...c);
  const pagina = Math.max(1, f.pagina ?? 1);
  const [linhas, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.solicitacoes.id,
        assunto: t.solicitacoes.assunto,
        status: t.solicitacoes.status,
        origem: t.solicitacoes.origem,
        prazo: t.solicitacoes.prazo,
        naoLida: t.solicitacoes.naoLidaEscritorio,
        createdAt: t.solicitacoes.createdAt,
        updatedAt: t.solicitacoes.updatedAt,
        avaliacao: t.solicitacoes.avaliacao,
        silenciada: sql<number>`EXISTS (SELECT 1 FROM solicitacao_silenciadas ss WHERE ss.solicitacao_id = ${t.solicitacoes.id} AND ss.usuario_id = ${s.userId})`,
        empresa: t.empresas.razaoSocial,
        departamento: t.departamentos.nome,
        responsavel: resp.nome,
      })
      .from(t.solicitacoes)
      .leftJoin(t.empresas, eq(t.empresas.id, t.solicitacoes.empresaId))
      .leftJoin(t.departamentos, eq(t.departamentos.id, t.solicitacoes.departamentoId))
      .leftJoin(resp, eq(resp.id, t.solicitacoes.responsavelId))
      .where(where)
      .orderBy(desc(t.solicitacoes.naoLidaEscritorio), desc(t.solicitacoes.updatedAt))
      .limit(limite)
      .offset((pagina - 1) * limite),
    db.select({ total: count() }).from(t.solicitacoes).leftJoin(t.empresas, eq(t.empresas.id, t.solicitacoes.empresaId)).where(where),
  ]);
  return { linhas, total, pagina };
}

export async function contarNaoLidas(s: Sessao) {
  if (s.perm.solicitacoes < 1) return 0;
  const [r] = await db
    .select({ n: count() })
    .from(t.solicitacoes)
    .where(and(eq(t.solicitacoes.escritorioId, s.escritorioId), condVisSol(s), eq(t.solicitacoes.naoLidaEscritorio, true), sql`NOT EXISTS (SELECT 1 FROM solicitacao_silenciadas ss WHERE ss.solicitacao_id = ${t.solicitacoes.id} AND ss.usuario_id = ${s.userId})`));
  return r?.n ?? 0;
}

export async function obterSolicitacao(s: Sessao, id: number) {
  const resp = alias(t.usuarios, "resp");
  const abriu = alias(t.usuarios, "abriu");
  const [sol] = await db
    .select({
      id: t.solicitacoes.id,
      assunto: t.solicitacoes.assunto,
      status: t.solicitacoes.status,
      origem: t.solicitacoes.origem,
      prazo: t.solicitacoes.prazo,
      empresaId: t.solicitacoes.empresaId,
      empresa: t.empresas.razaoSocial,
      departamentoId: t.solicitacoes.departamentoId,
      responsavelId: t.solicitacoes.responsavelId,
      responsavel: resp.nome,
      abertaPorUsuario: abriu.nome,
      abertaPorContatoId: t.solicitacoes.abertaPorContato,
      abertaPorContato: t.contatos.nome,
      emailContato: t.contatos.email,
      processoId: t.solicitacoes.processoId,
      naoLida: t.solicitacoes.naoLidaEscritorio,
      finalizadaEm: t.solicitacoes.finalizadaEm,
      avaliacao: t.solicitacoes.avaliacao,
      avaliacaoComentario: t.solicitacoes.avaliacaoComentario,
      createdAt: t.solicitacoes.createdAt,
      respostas: t.solicitacoes.respostas,
      formulario: sql<string | null>`(SELECT f.nome FROM solicitacao_formularios f WHERE f.id = ${t.solicitacoes.formularioId})`,
      silenciada: sql<number>`EXISTS (SELECT 1 FROM solicitacao_silenciadas ss WHERE ss.solicitacao_id = ${t.solicitacoes.id} AND ss.usuario_id = ${s.userId})`,
    })
    .from(t.solicitacoes)
    .leftJoin(t.empresas, eq(t.empresas.id, t.solicitacoes.empresaId))
    .leftJoin(resp, eq(resp.id, t.solicitacoes.responsavelId))
    .leftJoin(abriu, eq(abriu.id, t.solicitacoes.abertaPorUsuario))
    .leftJoin(t.contatos, eq(t.contatos.id, t.solicitacoes.abertaPorContato))
    .where(and(eq(t.solicitacoes.id, id), eq(t.solicitacoes.escritorioId, s.escritorioId), condVisSol(s)))
    .limit(1);
  if (!sol) return null;
  const [mensagens, anexos] = await Promise.all([mensagensDa(id, true), anexosDa(id, true)]);
  return { ...sol, mensagens, anexos };
}

/** Mensagens da solicitação. Para o cliente (comInternas = false) somem as notas internas. */
export function mensagensDa(solicitacaoId: number, comInternas: boolean) {
  return db
    .select({
      id: t.solicitacaoMensagens.id,
      tipo: t.solicitacaoMensagens.tipo,
      texto: t.solicitacaoMensagens.texto,
      createdAt: t.solicitacaoMensagens.createdAt,
      usuario: t.usuarios.nome,
      contato: t.contatos.nome,
    })
    .from(t.solicitacaoMensagens)
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.solicitacaoMensagens.usuarioId))
    .leftJoin(t.contatos, eq(t.contatos.id, t.solicitacaoMensagens.contatoId))
    .where(and(eq(t.solicitacaoMensagens.solicitacaoId, solicitacaoId), comInternas ? undefined : eq(t.solicitacaoMensagens.tipo, "mensagem")))
    .orderBy(asc(t.solicitacaoMensagens.createdAt), asc(t.solicitacaoMensagens.id));
}

export function anexosDa(solicitacaoId: number, comInternos: boolean) {
  return db
    .select({ id: t.solicitacaoAnexos.id, mensagemId: t.solicitacaoAnexos.mensagemId, nome: t.solicitacaoAnexos.nomeOriginal, tamanho: t.solicitacaoAnexos.tamanhoBytes, interno: t.solicitacaoAnexos.interno })
    .from(t.solicitacaoAnexos)
    .where(and(eq(t.solicitacaoAnexos.solicitacaoId, solicitacaoId), comInternos ? undefined : eq(t.solicitacaoAnexos.interno, false)))
    .orderBy(asc(t.solicitacaoAnexos.id));
}

export function listarRespostasPadrao(s: Sessao) {
  return db.select().from(t.respostasPadrao).where(eq(t.respostasPadrao.escritorioId, s.escritorioId)).orderBy(asc(t.respostasPadrao.titulo));
}

/** Resumo para o cliente no portal. */
export function solicitacoesDoContato(empresaId: number, escritorioId: number) {
  return db
    .select({
      id: t.solicitacoes.id,
      assunto: t.solicitacoes.assunto,
      status: t.solicitacoes.status,
      naoLida: t.solicitacoes.naoLidaCliente,
      updatedAt: t.solicitacoes.updatedAt,
      createdAt: t.solicitacoes.createdAt,
      departamento: t.departamentos.nome,
    })
    .from(t.solicitacoes)
    .leftJoin(t.departamentos, eq(t.departamentos.id, t.solicitacoes.departamentoId))
    .where(and(eq(t.solicitacoes.empresaId, empresaId), eq(t.solicitacoes.escritorioId, escritorioId), eq(t.solicitacoes.origem, "cliente")))
    .orderBy(desc(t.solicitacoes.updatedAt))
    .limit(100);
}
