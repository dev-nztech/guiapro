import { and, asc, count, eq, gte, inArray, lte, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, erroApi, json, paginacao } from "@/lib/api-token";
import { camposDemanda } from "@/lib/api-campos";

const STATUS = ["pendente", "entregue", "dispensada", "justificada"] as const;
const dataOk = (v: string | null) => v && /^\d{4}-\d{2}-\d{2}$/.test(v);


export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const u = new URL(req.url).searchParams;
  const { porPagina, pagina, offset } = paginacao(u);
  const cond: SQL[] = [eq(t.demandas.escritorioId, ctx.escritorioId)];
  const st = u.getAll("status").filter((x): x is (typeof STATUS)[number] => (STATUS as readonly string[]).includes(x));
  if (u.getAll("status").length && !st.length) return erroApi(400, `status deve ser um de: ${STATUS.join(", ")}.`);
  if (st.length) cond.push(inArray(t.demandas.status, st));
  if (u.get("empresa_id")) cond.push(eq(t.demandas.empresaId, Number(u.get("empresa_id"))));
  if (u.get("obrigacao_id")) cond.push(eq(t.demandas.obrigacaoId, Number(u.get("obrigacao_id"))));
  const doc = (u.get("cnpj") ?? "").replace(/\D/g, "");
  if (doc) cond.push(eq(t.empresas.cnpjCpf, doc));
  const comp = u.get("competencia");
  if (comp) {
    if (!/^\d{4}-\d{2}$/.test(comp)) return erroApi(400, "competencia no formato AAAA-MM.");
    cond.push(eq(t.demandas.competencia, `${comp}-01`));
  }
  for (const [param, col, op] of [["vencimento_de", t.demandas.prazoLegal, gte], ["vencimento_ate", t.demandas.prazoLegal, lte]] as const) {
    const v = u.get(param);
    if (v) {
      if (!dataOk(v)) return erroApi(400, `${param} no formato AAAA-MM-DD.`);
      cond.push(op(col, v));
    }
  }
  const onde = and(...cond);
  const base = () =>
    db
      .select(camposDemanda)
      .from(t.demandas)
      .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
      .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
      .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.demandas.responsavelId));
  const [dados, [{ total }]] = await Promise.all([
    base().where(onde).orderBy(asc(t.demandas.prazoLegal), asc(t.demandas.id)).limit(porPagina).offset(offset),
    db.select({ total: count() }).from(t.demandas).innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId)).where(onde),
  ]);
  return json({ dados, pagina, por_pagina: porPagina, total });
}
