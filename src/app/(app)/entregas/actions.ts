"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao, exigirSessao, hojeIso } from "@/data/sessao";
import { condVisibilidade, obterDemandaDoEscritorio, statusAberto } from "@/data/demandas";
import { gerarDemandas } from "@/lib/gerar-demandas";
import { addDias } from "@/lib/prazos";

export type Resultado = { ok: true; msg?: string } | { ok: false; msg: string };

function linhasAfetadas(res: unknown): number {
  return (res as [{ affectedRows: number }])[0].affectedRows;
}

export async function baixaRapida(id: number): Promise<Resultado> {
  const s = await exigirSessao();
  const d = await obterDemandaDoEscritorio(s, id);
  if (!d) return { ok: false, msg: "Demanda não encontrada." };
  if (d.exigirRobo) return { ok: false, msg: "Esta obrigação só pode ser baixada pelo robô." };

  const [cfg] = await db.select({ r: t.configuracoes.responsavelAoOk }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1);
  const res = await db
    .update(t.demandas)
    .set({ status: "entregue", protocolo: "OK", entregueEm: new Date(), entreguePor: s.userId, ...(cfg?.r === "quem_baixou" ? { responsavelId: s.userId } : {}) })
    .where(and(eq(t.demandas.id, id), statusAberto()));
  if (linhasAfetadas(res) === 0) return { ok: false, msg: "Outra pessoa já alterou esta demanda. Atualize a lista." };

  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "baixa_rapida" });
  revalidatePath("/entregas");
  return { ok: true };
}

export async function dispensaRapida(id: number): Promise<Resultado> {
  const s = await exigirSessao();
  if (s.podeDispensar === "nao") return { ok: false, msg: "Você não tem permissão para dispensar demandas." };
  if (s.podeDispensar === "sim_justificativa") return { ok: false, msg: "Abra a demanda e informe uma justificativa para dispensar." };
  const d = await obterDemandaDoEscritorio(s, id);
  if (!d) return { ok: false, msg: "Demanda não encontrada." };

  const res = await db
    .update(t.demandas)
    .set({ status: "dispensada", dispensadaEm: new Date(), dispensadaPor: s.userId })
    .where(and(eq(t.demandas.id, id), statusAberto()));
  if (linhasAfetadas(res) === 0) return { ok: false, msg: "Outra pessoa já alterou esta demanda. Atualize a lista." };

  await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "dispensada" });
  revalidatePath("/entregas");
  return { ok: true };
}

export async function gerarAgora(desde?: string): Promise<Resultado> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 3);
  const m = /^(\d{4})-(\d{2})$/.exec(desde ?? "");
  const r = await gerarDemandas(s.escritorioId, hojeIso(), m ? { ano: Number(m[1]), mes: Number(m[2]) } : undefined);
  revalidatePath("/entregas");
  const periodo = r.meses.length > 2 ? `${r.meses[0]} a ${r.meses[r.meses.length - 1]}` : r.meses.join(" e ");
  return { ok: true, msg: `${r.inseridas} demanda(s) nova(s) para ${periodo} (${r.candidatas} calculada(s)).` };
}

const dataOk = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Barra de ações em lote da lista: dispensar, alterar prazos, trocar responsável, justificar atraso. */
export async function acaoEmLote(form: FormData): Promise<Resultado> {
  const s = await exigirSessao();
  const acao = String(form.get("acao") ?? "");
  const ids = [...new Set(form.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
  const justificativa = String(form.get("justificativa") ?? "").trim().slice(0, 2000);
  if (!ids.length) return { ok: false, msg: "Nenhuma demanda selecionada." };

  if (acao === "dispensar" && s.podeDispensar !== "massa") return { ok: false, msg: "Você não tem permissão para dispensar em lote." };
  if ((acao === "prazo" || acao === "responsavel") && !s.perm.alterarPrazos) return { ok: false, msg: "Você não tem permissão para alterar prazos e responsáveis." };
  if (acao === "justificar" && justificativa.length < 5) return { ok: false, msg: "Explique o motivo do atraso (mín. 5 caracteres)." };
  if (!["dispensar", "prazo", "responsavel", "justificar"].includes(acao)) return { ok: false, msg: "Escolha o que fazer com as selecionadas." };

  const alvo = await db
    .select({ id: t.demandas.id, legal: t.demandas.prazoLegal, tecnico: t.demandas.prazoTecnico, responsavelId: t.demandas.responsavelId })
    .from(t.demandas)
    .where(and(inArray(t.demandas.id, ids), eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s), statusAberto()));
  if (!alvo.length) return { ok: false, msg: "Nenhuma das selecionadas está em aberto." };
  const alvoIds = alvo.map((a) => a.id);

  if (acao === "dispensar") {
    await db
      .update(t.demandas)
      .set({ status: "dispensada", dispensadaEm: new Date(), dispensadaPor: s.userId, justificativa: justificativa || null })
      .where(and(inArray(t.demandas.id, alvoIds), statusAberto()));
    await db.insert(t.demandaEventos).values(
      alvoIds.map((id) => ({ demandaId: id, usuarioId: s.userId, acao: "dispensada" as const, detalhe: { lote: true, ...(justificativa ? { justificativa } : {}) } })),
    );
    revalidatePath("/entregas");
    return { ok: true, msg: `${alvoIds.length} demanda(s) dispensada(s).` };
  }

  if (acao === "justificar") {
    await db.update(t.demandas).set({ status: "justificada", justificativa }).where(and(inArray(t.demandas.id, alvoIds), statusAberto()));
    await db.insert(t.demandaEventos).values(alvoIds.map((id) => ({ demandaId: id, usuarioId: s.userId, acao: "justificada" as const, detalhe: { justificativa, lote: true } })));
    revalidatePath("/entregas");
    return { ok: true, msg: `${alvoIds.length} demanda(s) com atraso justificado.` };
  }

  if (acao === "responsavel") {
    const novo = Number(form.get("responsavelId")) || null;
    if (novo) {
      const [u] = await db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(eq(t.usuarios.id, novo), eq(t.usuarios.escritorioId, s.escritorioId)));
      if (!u) return { ok: false, msg: "Usuário inválido." };
    }
    await db.update(t.demandas).set({ responsavelId: novo }).where(inArray(t.demandas.id, alvoIds));
    await db.insert(t.demandaEventos).values(alvoIds.map((id) => ({ demandaId: id, usuarioId: s.userId, acao: "responsavel_alterado" as const, detalhe: { para: novo, lote: true } })));
    revalidatePath("/entregas");
    return { ok: true, msg: `Responsável alterado em ${alvoIds.length} demanda(s).` };
  }

  // prazo: datas novas (as que vierem preenchidas) ou deslocamento em dias
  const novoLegal = String(form.get("prazoLegal") ?? "");
  const novoTec = String(form.get("prazoTecnico") ?? "");
  const desloc = Number(form.get("deslocarDias") ?? 0) || 0;
  if (!dataOk(novoLegal) && !dataOk(novoTec) && !desloc) return { ok: false, msg: "Informe a nova data ou quantos dias deslocar." };
  let alteradas = 0;
  let puladas = 0;
  for (const a of alvo) {
    let legal = dataOk(novoLegal) ? novoLegal : a.legal;
    let tecnico = dataOk(novoTec) ? novoTec : a.tecnico;
    if (desloc && !dataOk(novoLegal) && !dataOk(novoTec)) {
      legal = addDias(a.legal, desloc);
      tecnico = addDias(a.tecnico, desloc);
    }
    if (dataOk(novoLegal) && !dataOk(novoTec) && tecnico > legal) tecnico = legal;
    if (tecnico > legal) {
      puladas++;
      continue;
    }
    await db.update(t.demandas).set({ prazoLegal: legal, prazoTecnico: tecnico, prazoAlterado: true }).where(eq(t.demandas.id, a.id));
    await db.insert(t.demandaEventos).values({
      demandaId: a.id,
      usuarioId: s.userId,
      acao: "prazo_alterado",
      detalhe: { antes: { tecnico: a.tecnico, legal: a.legal }, depois: { tecnico, legal }, lote: true },
    });
    alteradas++;
  }
  revalidatePath("/entregas");
  return {
    ok: alteradas > 0,
    msg: `Prazos alterados em ${alteradas} demanda(s).${puladas ? ` ${puladas} ficaria(m) com prazo técnico depois do legal e não foi(ram) alterada(s).` : ""}`,
  };
}

// ---------- demanda avulsa (fora da geração automática) ----------

export type EstadoForm = { ok?: boolean; msg?: string; erros?: Record<string, string>; id?: number } | null;

export async function criarAvulsa(_p: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 3);
  const empresaId = Number(form.get("empresaId"));
  const obrigacaoId = Number(form.get("obrigacaoId"));
  const comp = String(form.get("competencia") ?? "");
  const legal = String(form.get("prazoLegal") ?? "");
  const tec = String(form.get("prazoTecnico") ?? "") || legal;
  const resp = Number(form.get("responsavelId")) || null;
  const erros: Record<string, string> = {};
  if (!empresaId) erros.empresaId = "Escolha a empresa";
  if (!obrigacaoId) erros.obrigacaoId = "Escolha a obrigação";
  if (!/^\d{4}-\d{2}$/.test(comp)) erros.competencia = "Informe a competência";
  if (!dataOk(legal)) erros.prazoLegal = "Informe o prazo legal";
  if (dataOk(legal) && tec > legal) erros.prazoTecnico = "O prazo técnico não pode passar do legal";
  if (Object.keys(erros).length) return { erros };

  const [[emp], [obr]] = await Promise.all([
    db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId))),
    db.select({ id: t.obrigacoes.id, departamentoId: t.obrigacoes.departamentoId }).from(t.obrigacoes).where(and(eq(t.obrigacoes.id, obrigacaoId), eq(t.obrigacoes.escritorioId, s.escritorioId))),
  ]);
  if (!emp || !obr) return { msg: "Empresa ou obrigação inválida." };

  let responsavelId = resp;
  if (!responsavelId) {
    const [r] = await db
      .select({ u: t.empresaResponsaveis.usuarioId })
      .from(t.empresaResponsaveis)
      .where(and(eq(t.empresaResponsaveis.empresaId, empresaId), eq(t.empresaResponsaveis.departamentoId, obr.departamentoId)));
    const [d] = await db.select({ u: t.departamentos.responsavelPadraoId }).from(t.departamentos).where(eq(t.departamentos.id, obr.departamentoId));
    responsavelId = r?.u ?? d?.u ?? null;
  }
  try {
    const [res] = await db.insert(t.demandas).values({
      escritorioId: s.escritorioId,
      empresaId,
      obrigacaoId,
      competencia: `${comp}-01`,
      prazoLegal: legal,
      prazoTecnico: tec,
      responsavelId,
      avulsa: true,
    });
    const id = (res as unknown as { insertId: number }).insertId;
    await db.insert(t.demandaEventos).values({ demandaId: id, usuarioId: s.userId, acao: "criada_avulsa" });
    revalidatePath("/entregas");
    return { ok: true, msg: "Demanda criada.", id };
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { msg: "Já existe essa obrigação para essa empresa nessa competência." };
    throw e;
  }
}
