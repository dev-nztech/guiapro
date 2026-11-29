import "server-only";
import { and, asc, count, desc, eq, inArray, like, lt, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

export type StatusProcesso = "em_andamento" | "concluido" | "suspenso" | "desistencia";

export const rotuloStatusProcesso: Record<StatusProcesso, string> = {
  em_andamento: "Em andamento",
  concluido: "Concluído",
  suspenso: "Suspenso",
  desistencia: "Desistência",
};

/** Nível 1: só processos em que a pessoa é gestora ou tem algum passo. */
export function condVisProcessos(s: Sessao): SQL | undefined {
  if (s.perm.processos >= 2) return undefined;
  return or(
    eq(t.processos.gestorId, s.userId),
    sql`EXISTS (SELECT 1 FROM processo_passos pp WHERE pp.processo_id = ${t.processos.id} AND pp.responsavel_id = ${s.userId})`,
    sql`${t.processos.modeloId} IN (SELECT m.id FROM processo_modelos m JOIN departamento_gestores g ON g.departamento_id = m.departamento_id WHERE g.usuario_id = ${s.userId})`,
  );
}

export interface FiltrosProcessos {
  q?: string;
  status: StatusProcesso[];
  gestorId?: number;
  responsavelId?: number;
  modeloId?: number;
  atrasados?: boolean;
  pagina?: number;
}

export const POR_PAGINA_PROC = 50;

function condicoes(s: Sessao, f: FiltrosProcessos, hoje: string): (SQL | undefined)[] {
  const c: (SQL | undefined)[] = [eq(t.processos.escritorioId, s.escritorioId), condVisProcessos(s)];
  if (f.status.length) c.push(inArray(t.processos.status, f.status));
  if (f.q) {
    const termo = `%${f.q}%`;
    c.push(or(like(t.empresas.razaoSocial, termo), like(t.processos.nome, termo), like(t.empresas.cnpjCpf, `%${f.q.replace(/\D/g, "") || f.q}%`)));
  }
  if (f.gestorId) c.push(eq(t.processos.gestorId, f.gestorId));
  if (f.modeloId) c.push(eq(t.processos.modeloId, f.modeloId));
  if (f.responsavelId)
    c.push(sql`EXISTS (SELECT 1 FROM processo_passos pp WHERE pp.processo_id = ${t.processos.id} AND pp.responsavel_id = ${f.responsavelId} AND pp.concluido_em IS NULL)`);
  if (f.atrasados) c.push(and(eq(t.processos.status, "em_andamento"), lt(t.processos.previsao, hoje)));
  return c;
}

export async function listarProcessos(s: Sessao, f: FiltrosProcessos, hoje: string, limite = POR_PAGINA_PROC) {
  const gestor = alias(t.usuarios, "gestor");
  const pagina = Math.max(1, f.pagina ?? 1);
  const where = and(...condicoes(s, f, hoje));
  const [linhas, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.processos.id,
        nome: t.processos.nome,
        status: t.processos.status,
        iniciadoEm: t.processos.iniciadoEm,
        previsao: t.processos.previsao,
        concluidoEm: t.processos.concluidoEm,
        empresaId: t.empresas.id,
        empresa: t.empresas.razaoSocial,
        codigoInterno: t.empresas.codigoInterno,
        gestor: gestor.nome,
        totalPassos: sql<number>`(SELECT COUNT(*) FROM processo_passos pp WHERE pp.processo_id = ${t.processos.id})`,
        passosFeitos: sql<number>`(SELECT COUNT(*) FROM processo_passos pp WHERE pp.processo_id = ${t.processos.id} AND pp.concluido_em IS NOT NULL)`,
        proximoPasso: sql<string | null>`(SELECT pp.titulo FROM processo_passos pp WHERE pp.processo_id = ${t.processos.id} AND pp.concluido_em IS NULL ORDER BY pp.ordem LIMIT 1)`,
        proximoPrazo: sql<string | null>`(SELECT DATE_FORMAT(pp.prazo, '%Y-%m-%d') FROM processo_passos pp WHERE pp.processo_id = ${t.processos.id} AND pp.concluido_em IS NULL ORDER BY pp.ordem LIMIT 1)`,
        proximoResp: sql<string | null>`(SELECT u.nome FROM processo_passos pp LEFT JOIN usuarios u ON u.id = pp.responsavel_id WHERE pp.processo_id = ${t.processos.id} AND pp.concluido_em IS NULL ORDER BY pp.ordem LIMIT 1)`,
      })
      .from(t.processos)
      .innerJoin(t.empresas, eq(t.empresas.id, t.processos.empresaId))
      .leftJoin(gestor, eq(gestor.id, t.processos.gestorId))
      .where(where)
      .orderBy(asc(t.processos.previsao), asc(t.empresas.razaoSocial))
      .limit(limite)
      .offset((pagina - 1) * limite),
    db.select({ total: count() }).from(t.processos).innerJoin(t.empresas, eq(t.empresas.id, t.processos.empresaId)).where(where),
  ]);
  return { linhas: linhas.map((l) => ({ ...l, totalPassos: Number(l.totalPassos), passosFeitos: Number(l.passosFeitos) })), total, pagina };
}

export async function obterProcesso(s: Sessao, id: number) {
  const gestor = alias(t.usuarios, "gestor");
  const [p] = await db
    .select({
      id: t.processos.id,
      nome: t.processos.nome,
      status: t.processos.status,
      iniciadoEm: t.processos.iniciadoEm,
      previsao: t.processos.previsao,
      concluidoEm: t.processos.concluidoEm,
      observacoes: t.processos.observacoes,
      gestorId: t.processos.gestorId,
      gestor: gestor.nome,
      modelo: t.processoModelos.nome,
      recorrenteId: t.processos.recorrenteId,
      empresaId: t.empresas.id,
      empresa: t.empresas.razaoSocial,
      cnpjCpf: t.empresas.cnpjCpf,
      codigoInterno: t.empresas.codigoInterno,
      visivelPortal: t.processos.visivelPortal,
      docsToken: t.processos.docsToken,
      docsExpiraEm: t.processos.docsExpiraEm,
    })
    .from(t.processos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.processos.empresaId))
    .leftJoin(gestor, eq(gestor.id, t.processos.gestorId))
    .leftJoin(t.processoModelos, eq(t.processoModelos.id, t.processos.modeloId))
    .where(and(eq(t.processos.id, id), eq(t.processos.escritorioId, s.escritorioId), condVisProcessos(s)))
    .limit(1);
  if (!p) return null;

  const resp = alias(t.usuarios, "resp");
  const conc = alias(t.usuarios, "conc");
  const [passos, anexos, eventos, contatos, docs] = await Promise.all([
    db
      .select({
        id: t.processoPassos.id,
        ordem: t.processoPassos.ordem,
        titulo: t.processoPassos.titulo,
        descricao: t.processoPassos.descricao,
        prazo: t.processoPassos.prazo,
        responsavelId: t.processoPassos.responsavelId,
        responsavel: resp.nome,
        pedeAutorizacao: t.processoPassos.pedeAutorizacao,
        autorizadoEm: t.processoPassos.autorizadoEm,
        emailCliente: t.processoPassos.emailCliente,
        textoEmail: t.processoPassos.textoEmail,
        opcoes: t.processoPassos.opcoes,
        condOrdem: t.processoPassos.condOrdem,
        condOpcao: t.processoPassos.condOpcao,
        escolha: t.processoPassos.escolha,
        pulado: t.processoPassos.pulado,
        concluidoEm: t.processoPassos.concluidoEm,
        concluidoPor: conc.nome,
      })
      .from(t.processoPassos)
      .leftJoin(resp, eq(resp.id, t.processoPassos.responsavelId))
      .leftJoin(conc, eq(conc.id, t.processoPassos.concluidoPor))
      .where(eq(t.processoPassos.processoId, id))
      .orderBy(asc(t.processoPassos.ordem)),
    db
      .select({
        id: t.processoAnexos.id,
        passoId: t.processoAnexos.passoId,
        nome: t.processoAnexos.nomeOriginal,
        tamanho: t.processoAnexos.tamanhoBytes,
        criadoEm: t.processoAnexos.createdAt,
        enviadoPor: t.usuarios.nome,
      })
      .from(t.processoAnexos)
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.processoAnexos.enviadoPor))
      .where(eq(t.processoAnexos.processoId, id))
      .orderBy(desc(t.processoAnexos.createdAt)),
    db
      .select({
        id: t.processoEventos.id,
        acao: t.processoEventos.acao,
        detalhe: t.processoEventos.detalhe,
        createdAt: t.processoEventos.createdAt,
        usuario: t.usuarios.nome,
        passoId: t.processoEventos.passoId,
      })
      .from(t.processoEventos)
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.processoEventos.usuarioId))
      .where(eq(t.processoEventos.processoId, id))
      .orderBy(desc(t.processoEventos.createdAt), desc(t.processoEventos.id)),
    db
      .select({ email: t.contatos.email })
      .from(t.contatos)
      .where(and(eq(t.contatos.empresaId, p.empresaId), eq(t.contatos.recebeGuias, true))),
    db.select().from(t.processoDocs).where(eq(t.processoDocs.processoId, id)).orderBy(asc(t.processoDocs.id)),
  ]);
  return { ...p, passos, anexos, eventos, docs, emails: contatos.map((c) => c.email).filter((e): e is string => Boolean(e)) };
}

export function listarModelos(s: Sessao, soAtivos = false) {
  return db
    .select({
      id: t.processoModelos.id,
      nome: t.processoModelos.nome,
      ativo: t.processoModelos.ativo,
      diasPrevistos: t.processoModelos.diasPrevistos,
      departamento: t.departamentos.nome,
      passos: sql<number>`(SELECT COUNT(*) FROM processo_modelo_passos mp WHERE mp.modelo_id = ${t.processoModelos.id})`,
      emAndamento: sql<number>`(SELECT COUNT(*) FROM processos pr WHERE pr.modelo_id = ${t.processoModelos.id} AND pr.status = 'em_andamento')`,
    })
    .from(t.processoModelos)
    .leftJoin(t.departamentos, eq(t.departamentos.id, t.processoModelos.departamentoId))
    .where(and(eq(t.processoModelos.escritorioId, s.escritorioId), soAtivos ? eq(t.processoModelos.ativo, true) : undefined))
    .orderBy(asc(t.processoModelos.nome));
}

export function listarModelosAtivos(s: Sessao) {
  return db.select({ id: t.processoModelos.id, nome: t.processoModelos.nome }).from(t.processoModelos).where(and(eq(t.processoModelos.escritorioId, s.escritorioId), eq(t.processoModelos.ativo, true))).orderBy(asc(t.processoModelos.nome));
}

export async function obterModeloProcesso(s: Sessao, id: number) {
  const [m] = await db
    .select()
    .from(t.processoModelos)
    .where(and(eq(t.processoModelos.id, id), eq(t.processoModelos.escritorioId, s.escritorioId)));
  if (!m) return null;
  const passos = await db.select().from(t.processoModeloPassos).where(eq(t.processoModeloPassos.modeloId, id)).orderBy(asc(t.processoModeloPassos.ordem));
  return { ...m, passos };
}

export function listarRecorrentes(s: Sessao) {
  return db
    .select({
      id: t.processosRecorrentes.id,
      empresa: t.empresas.razaoSocial,
      modelo: t.processoModelos.nome,
      gestor: t.usuarios.nome,
      frequencia: t.processosRecorrentes.frequencia,
      proximaData: t.processosRecorrentes.proximaData,
      ativo: t.processosRecorrentes.ativo,
    })
    .from(t.processosRecorrentes)
    .innerJoin(t.empresas, eq(t.empresas.id, t.processosRecorrentes.empresaId))
    .innerJoin(t.processoModelos, eq(t.processoModelos.id, t.processosRecorrentes.modeloId))
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.processosRecorrentes.gestorId))
    .where(eq(t.processosRecorrentes.escritorioId, s.escritorioId))
    .orderBy(asc(t.empresas.razaoSocial));
}

/** Passos pendentes da pessoa (para o painel). */
export async function contarPassosPendentes(s: Sessao, hoje: string) {
  const [r] = await db
    .select({
      meus: sql<number>`SUM(${t.processoPassos.responsavelId} = ${s.userId})`,
      meusAtrasados: sql<number>`SUM(${t.processoPassos.responsavelId} = ${s.userId} AND ${t.processoPassos.prazo} < ${hoje})`,
    })
    .from(t.processoPassos)
    .innerJoin(t.processos, eq(t.processos.id, t.processoPassos.processoId))
    .where(and(eq(t.processos.escritorioId, s.escritorioId), eq(t.processos.status, "em_andamento"), sql`${t.processoPassos.concluidoEm} IS NULL`));
  return { meus: Number(r?.meus ?? 0), meusAtrasados: Number(r?.meusAtrasados ?? 0) };
}

export async function listarEmpresasAtivas(s: Sessao) {
  return db
    .select({ id: t.empresas.id, nome: t.empresas.razaoSocial, codigo: t.empresas.codigoInterno })
    .from(t.empresas)
    .where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.ativa, true)))
    .orderBy(asc(t.empresas.razaoSocial));
}
