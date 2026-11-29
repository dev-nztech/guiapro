import "server-only";
import { and, asc, count, desc, eq, gte, inArray, like, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

export type FiltroStatus = "pendentes" | "justificadas" | "entregues" | "dispensadas";

export interface FiltrosDemandas {
  q?: string;
  status: FiltroStatus[];
  legalDe?: string;
  legalAte?: string;
  tecDe?: string;
  tecAte?: string;
  compDe?: string; // "AAAA-MM"
  compAte?: string;
  entDe?: string; // entregue/dispensada no dia (fuso de Brasília)
  entAte?: string;
  tagId?: number;
  responsavelId?: number;
  departamentoId?: number;
  grupoObrigacaoId?: number;
  ordem?: "prazo_legal" | "prazo_tecnico" | "empresa" | "obrigacao" | "competencia";
  pagina?: number;
  limite?: number;
}

const mapaStatus: Record<FiltroStatus, "pendente" | "justificada" | "entregue" | "dispensada"> = {
  pendentes: "pendente",
  justificadas: "justificada",
  entregues: "entregue",
  dispensadas: "dispensada",
};

export const POR_PAGINA = 50;

/** Demanda ainda "em aberto": pendente ou pendente com atraso justificado. */
export const STATUS_ABERTOS = ["pendente", "justificada"] as const;
export const statusAberto = () => inArray(t.demandas.status, [...STATUS_ABERTOS]);
export const estaAberta = (status: string) => (STATUS_ABERTOS as readonly string[]).includes(status);

/** Filtros forçados do usuário (departamento — inclui sub-departamentos —, grupo e tag da empresa). */
export function condRestricoes(s: Sessao): SQL | undefined {
  const c: SQL[] = [];
  const r = s.restr;
  if (r?.departamentos.length)
    c.push(sql`${t.demandas.obrigacaoId} IN (SELECT o.id FROM obrigacoes o JOIN departamentos d ON d.id = o.departamento_id WHERE d.id IN (${sql.join(r.departamentos.map((x) => sql`${x}`), sql`, `)}) OR d.pai_id IN (${sql.join(r.departamentos.map((x) => sql`${x}`), sql`, `)}))`);
  if (r?.grupos.length) c.push(sql`${t.demandas.empresaId} IN (SELECT e.id FROM empresas e WHERE e.grupo IN (${sql.join(r.grupos.map((x) => sql`${x}`), sql`, `)}))`);
  if (r?.tags.length) c.push(sql`${t.demandas.empresaId} IN (SELECT et.empresa_id FROM empresa_tags et WHERE et.tag_id IN (${sql.join(r.tags.map((x) => sql`${x}`), sql`, `)}))`);
  return c.length ? and(...c) : undefined;
}

/** Quais demandas a pessoa pode ver, conforme a permissão "demandas" e os filtros forçados. */
export function condVisibilidade(s: Sessao): SQL | undefined {
  return and(condPermissao(s), condRestricoes(s));
}

function condPermissao(s: Sessao): SQL | undefined {
  if (s.perm.demandas === "todas") return undefined;
  // gestor do departamento vê todas as demandas das obrigações do seu departamento
  const doDepartamentoQueGere = sql`${t.demandas.obrigacaoId} IN (SELECT o.id FROM obrigacoes o JOIN departamento_gestores g ON g.departamento_id = o.departamento_id WHERE g.usuario_id = ${s.userId})`;
  if (s.perm.demandas === "proprias") return or(eq(t.demandas.responsavelId, s.userId), doDepartamentoQueGere);
  return or(
    eq(t.demandas.responsavelId, s.userId),
    sql`${t.demandas.empresaId} IN (SELECT empresa_id FROM empresa_responsaveis WHERE usuario_id = ${s.userId})`,
    doDepartamentoQueGere,
  );
}

export async function listarDemandas(s: Sessao, f: FiltrosDemandas) {
  const resp = alias(t.usuarios, "resp");
  const condicoes: (SQL | undefined)[] = [eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s)];
  if (f.tagId) condicoes.push(sql`${t.demandas.empresaId} IN (SELECT empresa_id FROM empresa_tags WHERE tag_id = ${f.tagId})`);
  if (f.responsavelId) condicoes.push(eq(t.demandas.responsavelId, f.responsavelId));
  // o departamento inclui os sub-departamentos
  if (f.departamentoId) condicoes.push(or(eq(t.obrigacoes.departamentoId, f.departamentoId), eq(t.departamentos.paiId, f.departamentoId)));
  if (f.grupoObrigacaoId) condicoes.push(eq(t.obrigacoes.grupoId, f.grupoObrigacaoId));

  const status = (f.status.length ? f.status : (["pendentes"] as FiltroStatus[])).map((x) => mapaStatus[x]);
  condicoes.push(inArray(t.demandas.status, status));

  if (f.q) {
    const q = f.q.trim();
    const doc = q.replace(/[^0-9A-Za-z]/g, "");
    condicoes.push(
      or(
        like(t.empresas.razaoSocial, `%${q}%`),
        like(t.empresas.nomeFantasia, `%${q}%`),
        like(t.empresas.apelido, `%${q}%`),
        like(t.obrigacoes.nome, `%${q}%`),
        doc ? like(t.empresas.cnpjCpf, `%${doc}%`) : undefined,
        /^\d+$/.test(q) ? eq(t.empresas.codigoInterno, Number(q)) : undefined,
      ),
    );
  }
  if (f.legalDe) condicoes.push(gte(t.demandas.prazoLegal, f.legalDe));
  if (f.legalAte) condicoes.push(lte(t.demandas.prazoLegal, f.legalAte));
  if (f.tecDe) condicoes.push(gte(t.demandas.prazoTecnico, f.tecDe));
  if (f.tecAte) condicoes.push(lte(t.demandas.prazoTecnico, f.tecAte));
  if (f.compDe) condicoes.push(gte(t.demandas.competencia, `${f.compDe}-01`));
  if (f.compAte) condicoes.push(lte(t.demandas.competencia, `${f.compAte}-01`));
  const diaBaixa = sql`DATE(CONVERT_TZ(COALESCE(${t.demandas.entregueEm}, ${t.demandas.dispensadaEm}), '+00:00', '-03:00'))`;
  if (f.entDe) condicoes.push(sql`${diaBaixa} >= ${f.entDe}`);
  if (f.entAte) condicoes.push(sql`${diaBaixa} <= ${f.entAte}`);

  const where = and(...condicoes);
  const ordem = {
    prazo_legal: [asc(t.demandas.prazoLegal), asc(t.obrigacoes.nome), asc(t.empresas.razaoSocial)],
    prazo_tecnico: [asc(t.demandas.prazoTecnico), asc(t.obrigacoes.nome), asc(t.empresas.razaoSocial)],
    empresa: [asc(t.empresas.razaoSocial), asc(t.demandas.prazoLegal), asc(t.obrigacoes.nome)],
    obrigacao: [asc(t.obrigacoes.nome), asc(t.demandas.prazoLegal), asc(t.empresas.razaoSocial)],
    competencia: [desc(t.demandas.competencia), asc(t.obrigacoes.nome), asc(t.empresas.razaoSocial)],
  }[f.ordem ?? "prazo_legal"];
  const pagina = Math.max(1, f.pagina ?? 1);

  const base = db
    .select({
      id: t.demandas.id,
      status: t.demandas.status,
      competencia: t.demandas.competencia,
      prazoLegal: t.demandas.prazoLegal,
      prazoTecnico: t.demandas.prazoTecnico,
      protocolo: t.demandas.protocolo,
      obrigacao: t.obrigacoes.nome,
      competenciaRef: t.obrigacoes.competenciaRef,
      exigirRobo: t.obrigacoes.exigirRobo,
      passivelMulta: t.obrigacoes.passivelMulta,
      empresa: t.empresas.razaoSocial,
      codigoInterno: t.empresas.codigoInterno,
      cnpjCpf: t.empresas.cnpjCpf,
      departamento: t.departamentos.nome,
      responsavel: resp.nome,
      eventos: sql<number>`(select count(*) from demanda_eventos e where e.demanda_id = ${t.demandas.id})`,
      comentarioInterno: t.demandas.comentarioInterno,
      justificativa: t.demandas.justificativa,
      entregueEm: t.demandas.entregueEm,
      empresaId: t.demandas.empresaId,
      anexosEnviados: sql<number>`(select count(*) from demanda_anexos a where a.demanda_id = ${t.demandas.id} and a.envio_status = 'enviado')`,
      anexosLidos: sql<number>`(select count(*) from demanda_anexos a where a.demanda_id = ${t.demandas.id} and a.envio_status = 'enviado' and a.lido_em is not null)`,
    })
    .from(t.demandas)
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .leftJoin(resp, eq(resp.id, t.demandas.responsavelId));

  const [linhas, [{ total }]] = await Promise.all([
    base
      .where(where)
      .orderBy(...ordem)
      .limit(f.limite ?? POR_PAGINA)
      .offset(f.limite ? 0 : (pagina - 1) * POR_PAGINA),
    db
      .select({ total: count() })
      .from(t.demandas)
      .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
      .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
      .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
      .where(where),
  ]);
  return { linhas: linhas.map((l) => ({ ...l, anexosEnviados: Number(l.anexosEnviados), anexosLidos: Number(l.anexosLidos) })), total, pagina };
}

export async function contarAtrasadas(s: Sessao, hoje: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(t.demandas)
    .where(and(eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s), eq(t.demandas.status, "pendente"), lt(t.demandas.prazoLegal, hoje)));
  return n;
}

/** Busca a demanda garantindo que é do escritório da sessão. */
export async function obterDemandaDoEscritorio(s: Sessao, id: number) {
  const [d] = await db
    .select({
      id: t.demandas.id,
      status: t.demandas.status,
      exigirRobo: t.obrigacoes.exigirRobo,
    })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s)))
    .limit(1);
  return d ?? null;
}

export async function obterDemandaDetalhe(s: Sessao, id: number) {
  const resp = alias(t.usuarios, "resp");
  const entPor = alias(t.usuarios, "ent_por");
  const dspPor = alias(t.usuarios, "dsp_por");
  const [d] = await db
    .select({
      id: t.demandas.id,
      status: t.demandas.status,
      competencia: t.demandas.competencia,
      prazoLegal: t.demandas.prazoLegal,
      prazoTecnico: t.demandas.prazoTecnico,
      protocolo: t.demandas.protocolo,
      justificativa: t.demandas.justificativa,
      comentarioInterno: t.demandas.comentarioInterno,
      prazoAlterado: t.demandas.prazoAlterado,
      entregueEm: t.demandas.entregueEm,
      dispensadaEm: t.demandas.dispensadaEm,
      entreguePor: entPor.nome,
      dispensadaPor: dspPor.nome,
      responsavel: resp.nome,
      responsavelId: t.demandas.responsavelId,
      avulsa: t.demandas.avulsa,
      empresaId: t.empresas.id,
      empresa: t.empresas.razaoSocial,
      cnpjCpf: t.empresas.cnpjCpf,
      codigoInterno: t.empresas.codigoInterno,
      obrigacao: t.obrigacoes.nome,
      competenciaRef: t.obrigacoes.competenciaRef,
      exigirRobo: t.obrigacoes.exigirRobo,
      passivelMulta: t.obrigacoes.passivelMulta,
      comentarioPadrao: t.obrigacoes.comentarioPadrao,
      departamento: t.departamentos.nome,
      departamentoId: t.departamentos.id,
    })
    .from(t.demandas)
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .leftJoin(resp, eq(resp.id, t.demandas.responsavelId))
    .leftJoin(entPor, eq(entPor.id, t.demandas.entreguePor))
    .leftJoin(dspPor, eq(dspPor.id, t.demandas.dispensadaPor))
    .where(and(eq(t.demandas.id, id), eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s)))
    .limit(1);
  if (!d) return null;

  const [anexos, eventos, contatos] = await Promise.all([
    db.select().from(t.demandaAnexos).where(eq(t.demandaAnexos.demandaId, id)).orderBy(desc(t.demandaAnexos.createdAt)),
    db
      .select({
        id: t.demandaEventos.id,
        acao: t.demandaEventos.acao,
        detalhe: t.demandaEventos.detalhe,
        createdAt: t.demandaEventos.createdAt,
        usuario: t.usuarios.nome,
      })
      .from(t.demandaEventos)
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.demandaEventos.usuarioId))
      .where(eq(t.demandaEventos.demandaId, id))
      .orderBy(desc(t.demandaEventos.createdAt), desc(t.demandaEventos.id)),
    db
      .select({ nome: t.contatos.nome, email: t.contatos.email })
      .from(t.contatos)
      .where(
        and(
          eq(t.contatos.empresaId, d.empresaId),
          eq(t.contatos.recebeGuias, true),
          // sem departamentos marcados = recebe de todos
          sql`(NOT EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${t.contatos.id})
               OR EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${t.contatos.id} AND cd.departamento_id = ${d.departamentoId}))`,
        ),
      ),
  ]);
  return { ...d, anexos, eventos, destinatarios: contatos.filter((c) => c.email) };
}
