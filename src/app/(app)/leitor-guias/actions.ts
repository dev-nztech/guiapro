"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { removerArquivo } from "@/lib/arquivos";
import { baixarLeitura, candidatasDaGuia, registrarLeitura, type Envio } from "@/lib/leitor-servico";
import { escolherDemanda } from "@/lib/guia-leitor";

export type Estado = { ok?: boolean; msg?: string } | null;
const ENVIOS: Envio[] = ["nao", "imediato", "agendado", "pre_agendado"];
const envioDe = (v: FormDataEntryValue | null): Envio => (ENVIOS.includes(v as Envio) ? (v as Envio) : "nao");

function atualizar() {
  revalidatePath("/leitor-guias");
  revalidatePath("/entregas");
}

export async function enviarGuias(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const arquivos = form.getAll("arquivos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!arquivos.length) return { msg: "Escolha um ou mais PDFs." };
  if (arquivos.length > 50) return { msg: "Envie no máximo 50 PDFs por vez." };
  const erros: string[] = [];
  let lidas = 0;
  for (const f of arquivos) {
    const r = await registrarLeitura(s, f);
    if (r.erro) erros.push(r.erro);
    else lidas++;
  }
  atualizar();
  return { ok: lidas > 0, msg: `${lidas} guia(s) lida(s).${erros.length ? ` Recusadas: ${erros.join("; ")}` : ""}` };
}

export async function baixarGuia(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const demandaId = Number(form.get("demandaId"));
  if (!demandaId) return { msg: "Escolha a demanda." };
  const r = await baixarLeitura(s, Number(form.get("id")), demandaId, envioDe(form.get("envio")));
  atualizar();
  return r;
}

/** Dá baixa em todas as guias pendentes que já têm demanda identificada. */
export async function baixarIdentificadas(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const envio = envioDe(form.get("envio"));
  const pend = await db
    .select({ id: t.leiturasGuia.id, demandaId: t.leiturasGuia.demandaId })
    .from(t.leiturasGuia)
    .where(and(eq(t.leiturasGuia.escritorioId, s.escritorioId), eq(t.leiturasGuia.status, "pendente")));
  let ok = 0;
  const falhas: string[] = [];
  for (const l of pend) {
    if (!l.demandaId) continue;
    const r = await baixarLeitura(s, l.id, l.demandaId, envio);
    if (r.ok) ok++;
    else falhas.push(r.msg);
  }
  atualizar();
  return { ok: ok > 0, msg: `${ok} baixa(s) registrada(s).${falhas.length ? ` Problemas: ${falhas.slice(0, 5).join("; ")}` : ""}` };
}

export async function definirEmpresa(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const id = Number(form.get("id"));
  const empresaId = Number(form.get("empresaId"));
  const [l] = await db.select().from(t.leiturasGuia).where(and(eq(t.leiturasGuia.id, id), eq(t.leiturasGuia.escritorioId, s.escritorioId)));
  const [e] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!l || !e) return { msg: "Empresa não encontrada." };
  const melhor = escolherDemanda(await candidatasDaGuia(s, e.id, { tipo: l.tipoGuia, vencimento: l.vencimento, competencia: l.competencia }));
  await db.update(t.leiturasGuia).set({ empresaId: e.id, demandaId: melhor?.id ?? null, observacao: melhor ? null : "Escolha a demanda." }).where(eq(t.leiturasGuia.id, id));
  atualizar();
  return { ok: true, msg: "Empresa definida." };
}

export async function descartarGuia(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const id = Number(form.get("id"));
  const [l] = await db.select().from(t.leiturasGuia).where(and(eq(t.leiturasGuia.id, id), eq(t.leiturasGuia.escritorioId, s.escritorioId), eq(t.leiturasGuia.status, "pendente")));
  if (!l) return { msg: "Leitura não encontrada." };
  await db.update(t.leiturasGuia).set({ status: "descartada" }).where(eq(t.leiturasGuia.id, id));
  await removerArquivo(l.arquivoPath); // o PDF não foi para nenhuma demanda
  atualizar();
  return { ok: true, msg: "Guia descartada." };
}

/** Roda o robô (e-Contínuo) agora, na pasta configurada em ROBO_PASTA. */
export async function lerPastaAgora(): Promise<Estado> {
  const s = await exigirSessao();
  if (!s.perm.configuracoes && s.perm.demandas !== "todas") return { msg: "Sem permissão para rodar o robô." };
  const { processarPasta } = await import("@/lib/robo-guias");
  const r = await processarPasta(s.escritorioId);
  atualizar();
  if (!r.lidos && r.erros.length) return { msg: r.erros.slice(0, 3).join(" ") };
  return { ok: true, msg: `Pasta lida: ${r.lidos} guia(s), ${r.baixados} baixada(s) automaticamente, ${r.pendentes} para conferir.${r.erros.length ? ` Avisos: ${r.erros.slice(0, 3).join("; ")}` : ""}` };
}
