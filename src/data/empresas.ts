import "server-only";
import { and, asc, count, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";

/** Filtros forçados por grupo/tag também valem na lista de empresas. */
export function condEmpresasRestritas(s: Sessao) {
  const r = s.restr;
  return and(
    r?.grupos.length ? inArray(t.empresas.grupo, r.grupos) : undefined,
    r?.tags.length ? sql`${t.empresas.id} IN (SELECT empresa_id FROM empresa_tags WHERE tag_id IN (${sql.join(r.tags.map((x) => sql`${x}`), sql`, `)}))` : undefined,
  );
}

export async function listarEmpresas(s: Sessao, q = "", pagina = 1, porPagina = 25, tagId?: number, situacao: "todas" | "ativas" | "inativas" = "todas") {
  const filtro = and(
    eq(t.empresas.escritorioId, s.escritorioId),
    q
      ? or(
          like(t.empresas.razaoSocial, `%${q}%`),
          like(t.empresas.nomeFantasia, `%${q}%`),
          like(t.empresas.apelido, `%${q}%`),
          like(t.empresas.cnpjCpf, `%${q.replace(/[^0-9A-Za-z]/g, "")}%`),
        )
      : undefined,
    tagId ? sql`${t.empresas.id} IN (SELECT empresa_id FROM empresa_tags WHERE tag_id = ${tagId})` : undefined,
    condEmpresasRestritas(s),
    situacao === "todas" ? undefined : eq(t.empresas.ativa, situacao === "ativas"),
  );
  const [linhas, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.empresas.id,
        codigoInterno: t.empresas.codigoInterno,
        cnpjCpf: t.empresas.cnpjCpf,
        razaoSocial: t.empresas.razaoSocial,
        nomeFantasia: t.empresas.nomeFantasia,
        apelido: t.empresas.apelido,
        motivoInativacao: t.empresas.motivoInativacao,
        cidade: t.empresas.cidade,
        uf: t.empresas.uf,
        grupo: t.empresas.grupo,
        ativa: t.empresas.ativa,
        regime: t.regimesTributarios.nome,
      })
      .from(t.empresas)
      .leftJoin(t.regimesTributarios, eq(t.regimesTributarios.id, t.empresas.regimeId))
      .where(filtro)
      .orderBy(asc(t.empresas.razaoSocial))
      .limit(porPagina)
      .offset((pagina - 1) * porPagina),
    db.select({ total: count() }).from(t.empresas).where(filtro),
  ]);

  const ids = linhas.map((l) => l.id);
  const responsaveis = ids.length
    ? await db
        .select({
          empresaId: t.empresaResponsaveis.empresaId,
          departamento: t.departamentos.nome,
          usuario: t.usuarios.nome,
        })
        .from(t.empresaResponsaveis)
        .innerJoin(t.departamentos, eq(t.departamentos.id, t.empresaResponsaveis.departamentoId))
        .innerJoin(t.usuarios, eq(t.usuarios.id, t.empresaResponsaveis.usuarioId))
        .where(inArray(t.empresaResponsaveis.empresaId, ids))
    : [];

  const tagsDasEmpresas = ids.length
    ? await db
        .select({ empresaId: t.empresaTags.empresaId, nome: t.tags.nome })
        .from(t.empresaTags)
        .innerJoin(t.tags, eq(t.tags.id, t.empresaTags.tagId))
        .where(inArray(t.empresaTags.empresaId, ids))
    : [];

  return {
    total,
    linhas: linhas.map((l) => ({
      ...l,
      responsaveis: responsaveis.filter((r) => r.empresaId === l.id),
      tags: tagsDasEmpresas.filter((x) => x.empresaId === l.id).map((x) => x.nome),
    })),
  };
}

export async function obterEmpresa(s: Sessao, id: number) {
  const [e] = await db
    .select()
    .from(t.empresas)
    // os filtros forçados (grupo/tag) valem também na ficha, não só na lista: trocar o id na URL não fura a restrição
    .where(and(eq(t.empresas.id, id), eq(t.empresas.escritorioId, s.escritorioId), condEmpresasRestritas(s)))
    .limit(1);
  if (!e) return null;
  const [obrigs, resps, tagsEmp] = await Promise.all([
    db.select().from(t.empresaObrigacoes).where(eq(t.empresaObrigacoes.empresaId, id)),
    db.select().from(t.empresaResponsaveis).where(eq(t.empresaResponsaveis.empresaId, id)),
    db.select({ nome: t.tags.nome }).from(t.empresaTags).innerJoin(t.tags, eq(t.tags.id, t.empresaTags.tagId)).where(eq(t.empresaTags.empresaId, id)),
  ]);
  return {
    ...e,
    honorarioCentavos: s.perm.verHonorarios ? e.honorarioCentavos : null,
    tags: tagsEmp.map((x) => x.nome),
    obrigacaoIds: obrigs.map((o) => o.obrigacaoId),
    responsaveis: Object.fromEntries(resps.map((r) => [r.departamentoId, r.usuarioId])) as Record<number, number>,
  };
}

export async function listarContatos(s: Sessao, empresaId: number) {
  const lista = await db
    .select({
      id: t.contatos.id,
      nome: t.contatos.nome,
      cargo: t.contatos.cargo,
      telefone: t.contatos.telefone,
      email: t.contatos.email,
      recebeGuias: t.contatos.recebeGuias,
      whatsapp: t.contatos.whatsapp,
      recebeWhatsapp: t.contatos.recebeWhatsapp,
      portalAtivo: t.contatos.portalAtivo,
      portalUltimoAcesso: t.contatos.portalUltimoAcesso,
    })
    .from(t.contatos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .where(and(eq(t.contatos.empresaId, empresaId), eq(t.empresas.escritorioId, s.escritorioId)))
    .orderBy(asc(t.contatos.nome));
  const deps = lista.length
    ? await db
        .select({ contatoId: t.contatoDepartamentos.contatoId, id: t.departamentos.id, nome: t.departamentos.nome })
        .from(t.contatoDepartamentos)
        .innerJoin(t.departamentos, eq(t.departamentos.id, t.contatoDepartamentos.departamentoId))
        .where(inArray(t.contatoDepartamentos.contatoId, lista.map((c) => c.id)))
    : [];
  return lista.map((c) => {
    const meus = deps.filter((d) => d.contatoId === c.id);
    return { ...c, departamentos: meus.map((d) => d.nome), departamentoIds: meus.map((d) => d.id) };
  });
}

export function listarTags(s: Sessao) {
  return db.select({ id: t.tags.id, nome: t.tags.nome }).from(t.tags).where(eq(t.tags.escritorioId, s.escritorioId)).orderBy(asc(t.tags.nome));
}

/** regimeId → obrigações padrão (para marcar no cadastro da empresa). */
export async function mapaRegimeObrigacoes(s: Sessao): Promise<Record<number, number[]>> {
  const linhas = await db
    .select({ regimeId: t.regimeObrigacoes.regimeId, obrigacaoId: t.regimeObrigacoes.obrigacaoId })
    .from(t.regimeObrigacoes)
    .innerJoin(t.regimesTributarios, eq(t.regimesTributarios.id, t.regimeObrigacoes.regimeId))
    .where(eq(t.regimesTributarios.escritorioId, s.escritorioId));
  const mapa: Record<number, number[]> = {};
  for (const l of linhas) (mapa[l.regimeId] ??= []).push(l.obrigacaoId);
  return mapa;
}

export function listarArquivosEmpresa(s: Sessao, empresaId: number) {
  return db
    .select({
      id: t.empresaArquivos.id,
      nome: t.empresaArquivos.nomeOriginal,
      descricao: t.empresaArquivos.descricao,
      tamanho: t.empresaArquivos.tamanhoBytes,
      departamento: t.departamentos.nome,
      criadoEm: t.empresaArquivos.createdAt,
      enviadoPor: t.usuarios.nome,
    })
    .from(t.empresaArquivos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaArquivos.empresaId))
    .leftJoin(t.departamentos, eq(t.departamentos.id, t.empresaArquivos.departamentoId))
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.empresaArquivos.enviadoPor))
    .where(and(eq(t.empresaArquivos.empresaId, empresaId), eq(t.empresas.escritorioId, s.escritorioId)))
    .orderBy(desc(t.empresaArquivos.createdAt));
}
