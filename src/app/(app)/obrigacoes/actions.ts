"use server";
import { and, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { competenciaRefValores } from "@/db/schema";
import { contarVinculosObrigacoes } from "@/data/vinculos-obrigacao";
import { descreverVinculosObrigacao } from "@/lib/vinculos-obrigacao";
import { idsDoFormulario, type ResultadoExclusao } from "@/lib/exclusao";

/**
 * Exclusão segura: apaga só as obrigações sem movimento (demandas, documentos do e-Contínuo).
 * Prazos, marcação nas empresas, ligação com regimes e com templates saem junto, em cascata.
 */
export async function excluirObrigacoes(_p: ResultadoExclusao, form: FormData): Promise<ResultadoExclusao> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 4);
  const ids = idsDoFormulario(form.getAll("ids"));
  if (!ids.length) return { erro: "Selecione ao menos uma obrigação.", excluidas: [], bloqueadas: [] };
  const r = await db.transaction(async (tx) => {
    const obrigacoes = await tx
      .select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome })
      .from(t.obrigacoes)
      .where(and(inArray(t.obrigacoes.id, ids), eq(t.obrigacoes.escritorioId, s.escritorioId)))
      .for("update");
    const vinculos = await contarVinculosObrigacoes(obrigacoes.map((o) => o.id), tx);
    const livres: typeof obrigacoes = [];
    const bloqueadas: { id: number; nome: string; motivos: string[] }[] = [];
    for (const o of obrigacoes) {
      const motivos = descreverVinculosObrigacao(vinculos.get(o.id) ?? {});
      if (motivos.length) bloqueadas.push({ ...o, motivos });
      else livres.push(o);
    }
    if (livres.length) await tx.delete(t.obrigacoes).where(and(inArray(t.obrigacoes.id, livres.map((o) => o.id)), eq(t.obrigacoes.escritorioId, s.escritorioId)));
    return { excluidas: livres.map((o) => o.nome), bloqueadas };
  });
  revalidatePath("/obrigacoes");
  revalidatePath("/grupos");
  if (form.get("voltar") === "1" && r.excluidas.length) redirect("/obrigacoes");
  return r;
}

const mesSchema = z.string().transform((v, ctx) => {
  if (v === "nao_tem") return { tipo: "nao_tem" as const, dia: null };
  if (v === "ultimo") return { tipo: "ultimo_dia_util" as const, dia: null };
  const [k, n] = v.split(":");
  const dia = Number(n);
  if (k === "util" && dia >= 1 && dia <= 20) return { tipo: "dia_util" as const, dia };
  if (k === "fixo" && dia >= 1 && dia <= 31) return { tipo: "dia_fixo" as const, dia };
  ctx.addIssue({ code: "custom", message: "Prazo inválido" });
  return z.NEVER;
});

const bool = z.preprocess((v) => v === "on" || v === "true", z.boolean());

const obrigacaoSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  nome: z.string().trim().min(2, "Informe o nome").max(150),
  mininome: z.string().trim().min(1, "Informe o nome curto").max(30),
  departamentoId: z.coerce.number().int().positive("Escolha o departamento"),
  grupoId: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  tipo: z.enum(["obrigacao", "tarefa_agendada"]),
  tempoPrevistoMin: z.coerce.number().int().min(0).max(5000),
  lembrarDiasAntes: z.coerce.number().int().min(0).max(180),
  tipoDiasAntes: z.enum(["uteis", "corridos"]),
  diaNaoUtil: z.enum(["antecipar", "postergar", "manter"]),
  competenciaRef: z.enum(competenciaRefValores),
  sabadoUtil: bool,
  exigirRobo: bool,
  passivelMulta: bool,
  alertaGuiaNaoLida: bool,
  ativa: bool,
  comentarioPadrao: z.string().trim().max(5000).optional(),
  meses: z.array(mesSchema).length(12),
});

export type EstadoForm = { erros?: Record<string, string>; msg?: string } | null;

export async function salvarObrigacao(_prev: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 4);
  const bruto = Object.fromEntries(form.entries());
  const parsed = obrigacaoSchema.safeParse({
    ...bruto,
    id: bruto.id || undefined,
    meses: Array.from({ length: 12 }, (_, i) => String(form.get(`mes_${i + 1}`) ?? "nao_tem")),
  });
  if (!parsed.success) {
    const erros: Record<string, string> = {};
    for (const issue of parsed.error.issues) erros[String(issue.path[0])] ??= issue.message;
    return { erros };
  }
  const { id, meses, ...dados } = parsed.data;

  // departamento precisa ser do escritório
  const [dep] = await db
    .select({ id: t.departamentos.id })
    .from(t.departamentos)
    .where(and(eq(t.departamentos.id, dados.departamentoId), eq(t.departamentos.escritorioId, s.escritorioId)));
  if (!dep) return { erros: { departamentoId: "Departamento inválido" } };
  if (dados.grupoId) {
    const [g] = await db.select({ id: t.obrigacaoGrupos.id }).from(t.obrigacaoGrupos).where(and(eq(t.obrigacaoGrupos.id, dados.grupoId), eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)));
    if (!g) dados.grupoId = null;
  }

  const regimeIdsForm = form.getAll("regimes").map(Number).filter(Boolean);
  const regimeIds = regimeIdsForm.length
    ? (
        await db
          .select({ id: t.regimesTributarios.id })
          .from(t.regimesTributarios)
          .where(and(inArray(t.regimesTributarios.id, regimeIdsForm), eq(t.regimesTributarios.escritorioId, s.escritorioId)))
      ).map((r) => r.id)
    : [];

  try {
    await db.transaction(async (tx) => {
      let obrigId = id;
      if (obrigId) {
        const [res] = await tx
          .update(t.obrigacoes)
          .set({ ...dados, comentarioPadrao: dados.comentarioPadrao || null })
          .where(and(eq(t.obrigacoes.id, obrigId), eq(t.obrigacoes.escritorioId, s.escritorioId)));
        if ((res as unknown as { affectedRows: number }).affectedRows === 0) throw new Error("NAO_ENCONTRADA");
        await tx.delete(t.obrigacaoPrazos).where(eq(t.obrigacaoPrazos.obrigacaoId, obrigId));
      } else {
        const [res] = await tx
          .insert(t.obrigacoes)
          .values({ ...dados, comentarioPadrao: dados.comentarioPadrao || null, escritorioId: s.escritorioId });
        obrigId = (res as unknown as { insertId: number }).insertId;
      }
      await tx.insert(t.obrigacaoPrazos).values(meses.map((m, i) => ({ obrigacaoId: obrigId!, mes: i + 1, ...m })));
      await tx.delete(t.regimeObrigacoes).where(eq(t.regimeObrigacoes.obrigacaoId, obrigId!));
      if (regimeIds.length) await tx.insert(t.regimeObrigacoes).values(regimeIds.map((r) => ({ regimeId: r, obrigacaoId: obrigId! })));
    });
  } catch (e) {
    const msg = String((e as Error).message);
    if (msg.includes("Duplicate")) return { erros: { nome: "Já existe uma obrigação com esse nome" } };
    if (msg === "NAO_ENCONTRADA") return { msg: "Obrigação não encontrada." };
    throw e;
  }
  revalidatePath("/obrigacoes");
  redirect("/obrigacoes");
}

export type EstadoGrupo = { ok?: boolean; msg?: string } | null;

export async function salvarGrupoObrigacoes(_p: EstadoGrupo, form: FormData): Promise<EstadoGrupo> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 4);
  const id = Number(form.get("id")) || null;
  if (id && form.get("excluir") === "1") {
    await db.delete(t.obrigacaoGrupos).where(and(eq(t.obrigacaoGrupos.id, id), eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)));
    revalidatePath("/obrigacoes");
    revalidatePath("/grupos");
    return { ok: true, msg: "Grupo excluído (as obrigações ficam sem grupo)." };
  }
  const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
  if (nome.length < 2) return { msg: "Informe o nome do grupo." };
  try {
    if (id) await db.update(t.obrigacaoGrupos).set({ nome }).where(and(eq(t.obrigacaoGrupos.id, id), eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)));
    else await db.insert(t.obrigacaoGrupos).values({ escritorioId: s.escritorioId, nome });
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { msg: "Já existe um grupo com esse nome." };
    throw e;
  }
  revalidatePath("/obrigacoes");
  revalidatePath("/grupos");
  return { ok: true, msg: "Grupo salvo." };
}
