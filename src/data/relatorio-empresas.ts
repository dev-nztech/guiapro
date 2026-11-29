import "server-only";
import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "./sessao";
import { condEmpresasRestritas } from "./empresas";

export interface FiltroRelEmp { situacao: "todas" | "ativas" | "inativas"; regimeId?: number; grupo?: string; responsavelId?: number; tagId?: number; obrigacaoId?: number }

export function filtrosRelEmp(sp: URLSearchParams): FiltroRelEmp {
  const sit = sp.get("situacao");
  return {
    situacao: sit === "ativas" || sit === "inativas" ? sit : "todas",
    regimeId: Number(sp.get("regime")) || undefined,
    grupo: sp.get("grupo") || undefined,
    responsavelId: Number(sp.get("resp")) || undefined,
    tagId: Number(sp.get("tag")) || undefined,
    obrigacaoId: Number(sp.get("obrigacao")) || undefined,
  };
}

/** Empresas com regime, responsáveis, contatos e número de obrigações; usado na tela e no CSV. */
export async function relatorioEmpresas(s: Sessao, f: FiltroRelEmp) {
  const cond: (SQL | undefined)[] = [eq(t.empresas.escritorioId, s.escritorioId), condEmpresasRestritas(s)];
  if (f.situacao !== "todas") cond.push(eq(t.empresas.ativa, f.situacao === "ativas"));
  if (f.regimeId) cond.push(eq(t.empresas.regimeId, f.regimeId));
  if (f.grupo) cond.push(eq(t.empresas.grupo, f.grupo));
  if (f.responsavelId) cond.push(sql`${t.empresas.id} IN (SELECT empresa_id FROM empresa_responsaveis WHERE usuario_id = ${f.responsavelId})`);
  if (f.tagId) cond.push(sql`${t.empresas.id} IN (SELECT empresa_id FROM empresa_tags WHERE tag_id = ${f.tagId})`);
  if (f.obrigacaoId) cond.push(sql`${t.empresas.id} IN (SELECT empresa_id FROM empresa_obrigacoes WHERE obrigacao_id = ${f.obrigacaoId})`);
  return db
    .select({
      id: t.empresas.id,
      codigo: t.empresas.codigoInterno,
      cnpjCpf: t.empresas.cnpjCpf,
      razaoSocial: t.empresas.razaoSocial,
      apelido: t.empresas.apelido,
      cidade: t.empresas.cidade,
      uf: t.empresas.uf,
      grupo: t.empresas.grupo,
      regime: t.regimesTributarios.nome,
      ativa: t.empresas.ativa,
      clienteDesde: t.empresas.clienteDesde,
      responsaveis: sql<string | null>`(SELECT GROUP_CONCAT(CONCAT(d.nome, ': ', u.nome) ORDER BY d.nome SEPARATOR '; ') FROM empresa_responsaveis er JOIN departamentos d ON d.id = er.departamento_id JOIN usuarios u ON u.id = er.usuario_id WHERE er.empresa_id = ${t.empresas.id})`,
      contatos: sql<string | null>`(SELECT GROUP_CONCAT(COALESCE(c.email, c.nome) SEPARATOR '; ') FROM contatos c WHERE c.empresa_id = ${t.empresas.id})`,
      obrigacoes: sql<number>`(SELECT COUNT(*) FROM empresa_obrigacoes eo WHERE eo.empresa_id = ${t.empresas.id})`,
    })
    .from(t.empresas)
    .leftJoin(t.regimesTributarios, eq(t.regimesTributarios.id, t.empresas.regimeId))
    .where(and(...cond))
    .orderBy(asc(t.empresas.razaoSocial))
    .limit(5000);
}
