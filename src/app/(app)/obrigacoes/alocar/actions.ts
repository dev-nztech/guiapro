"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string } | null;

/** Deixa a obrigação vinculada exatamente às empresas marcadas (entre as listadas na tela). */
export async function salvarAlocacao(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 2);
  const obrigacaoId = Number(form.get("obrigacaoId"));
  const [o] = await db
    .select({ id: t.obrigacoes.id, tipo: t.obrigacoes.tipo })
    .from(t.obrigacoes)
    .where(and(eq(t.obrigacoes.id, obrigacaoId), eq(t.obrigacoes.escritorioId, s.escritorioId)));
  if (!o) return { msg: "Obrigação inválida." };

  const listadas = form.getAll("listadas").map(Number).filter(Boolean);
  const marcadas = new Set(form.getAll("empresas").map(Number).filter(Boolean));
  const aPartirMes = String(form.get("aPartirDe") ?? "");
  const aPartirDe = /^\d{4}-\d{2}$/.test(aPartirMes) ? `${aPartirMes}-01` : null;
  if (!listadas.length) return { msg: "Nenhuma empresa na tela." };

  const validas = (
    await db
      .select({ id: t.empresas.id })
      .from(t.empresas)
      .where(and(eq(t.empresas.escritorioId, s.escritorioId), inArray(t.empresas.id, listadas)))
  ).map((e) => e.id);
  const incluir = validas.filter((id) => marcadas.has(id));
  const remover = validas.filter((id) => !marcadas.has(id));

  // tarefa agendada: data própria por empresa (campo data_<id>) ou uma data para todas as marcadas
  const dataTodas = String(form.get("dataTodas") ?? "");
  const dataDe = (id: number) => {
    const v = String(form.get(`data_${id}`) ?? "") || dataTodas;
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  };
  const tarefa = o.tipo === "tarefa_agendada";
  if (tarefa && incluir.some((id) => !dataDe(id))) return { msg: "Tarefa agendada: informe a data de cada empresa marcada (ou a data para todas)." };

  await db.transaction(async (tx) => {
    if (incluir.length && !tarefa)
      await tx
        .insert(t.empresaObrigacoes)
        .values(incluir.map((empresaId) => ({ empresaId, obrigacaoId, aPartirDe })))
        .onDuplicateKeyUpdate({ set: { obrigacaoId } }); // já vinculada: mantém como está
    for (const empresaId of tarefa ? incluir : [])
      await tx.insert(t.empresaObrigacoes).values({ empresaId, obrigacaoId, dataUnica: dataDe(empresaId) }).onDuplicateKeyUpdate({ set: { dataUnica: dataDe(empresaId) } });
    if (remover.length)
      await tx
        .delete(t.empresaObrigacoes)
        .where(and(eq(t.empresaObrigacoes.obrigacaoId, obrigacaoId), inArray(t.empresaObrigacoes.empresaId, remover)));
  });
  revalidatePath("/obrigacoes/alocar");
  return {
    ok: true,
    msg: `Obrigação em ${incluir.length} empresa(s) desta lista. As demandas aparecem na próxima geração (botão "Gerar demandas" na Lista de entregas).`,
  };
}
