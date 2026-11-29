import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, erroApi, json, paginacao } from "@/lib/api-token";

const STATUS = ["em_andamento", "concluido", "suspenso", "desistencia"];

export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const u = new URL(req.url).searchParams;
  const { porPagina, pagina, offset } = paginacao(u);
  const cond: SQL[] = [eq(t.processos.escritorioId, ctx.escritorioId)];
  const st = u.get("status");
  if (st) {
    if (!STATUS.includes(st)) return erroApi(400, `status deve ser um de: ${STATUS.join(", ")}.`);
    cond.push(eq(t.processos.status, st as "em_andamento"));
  }
  if (u.get("empresa_id")) cond.push(eq(t.processos.empresaId, Number(u.get("empresa_id"))));
  const onde = and(...cond);
  const [dados, [{ total }]] = await Promise.all([
    db
      .select({ id: t.processos.id, nome: t.processos.nome, empresa_id: t.processos.empresaId, empresa: t.empresas.razaoSocial, status: t.processos.status, iniciado_em: t.processos.iniciadoEm, previsao: t.processos.previsao, gestor: t.usuarios.nome })
      .from(t.processos)
      .innerJoin(t.empresas, eq(t.empresas.id, t.processos.empresaId))
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.processos.gestorId))
      .where(onde)
      .orderBy(desc(t.processos.id))
      .limit(porPagina)
      .offset(offset),
    db.select({ total: count() }).from(t.processos).where(onde),
  ]);
  return json({ dados, pagina, por_pagina: porPagina, total });
}
