import { and, asc, count, eq, like, or, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, json, paginacao } from "@/lib/api-token";

export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const u = new URL(req.url).searchParams;
  const { porPagina, pagina, offset } = paginacao(u);
  const cond: SQL[] = [eq(t.empresas.escritorioId, ctx.escritorioId)];
  if (u.get("ativa") === "1" || u.get("ativa") === "true") cond.push(eq(t.empresas.ativa, true));
  if (u.get("ativa") === "0" || u.get("ativa") === "false") cond.push(eq(t.empresas.ativa, false));
  const doc = (u.get("cnpj") ?? "").replace(/\D/g, "");
  if (doc) cond.push(eq(t.empresas.cnpjCpf, doc));
  const q = u.get("q")?.trim();
  if (q) cond.push(or(like(t.empresas.razaoSocial, `%${q}%`), like(t.empresas.nomeFantasia, `%${q}%`))!);
  const onde = and(...cond);
  const [linhas, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.empresas.id,
        codigo: t.empresas.codigoInterno,
        cnpj_cpf: t.empresas.cnpjCpf,
        razao_social: t.empresas.razaoSocial,
        nome_fantasia: t.empresas.nomeFantasia,
        cidade: t.empresas.cidade,
        uf: t.empresas.uf,
        regime: t.regimesTributarios.nome,
        grupo: t.empresas.grupo,
        ativa: t.empresas.ativa,
        atualizada_em: t.empresas.updatedAt,
      })
      .from(t.empresas)
      .leftJoin(t.regimesTributarios, eq(t.regimesTributarios.id, t.empresas.regimeId))
      .where(onde)
      .orderBy(asc(t.empresas.razaoSocial))
      .limit(porPagina)
      .offset(offset),
    db.select({ total: count() }).from(t.empresas).where(onde),
  ]);
  return json({ dados: linhas, pagina, por_pagina: porPagina, total });
}
