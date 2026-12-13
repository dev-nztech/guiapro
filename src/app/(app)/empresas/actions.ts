"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { condEmpresasRestritas } from "@/data/empresas";
import { limparDocumento } from "@/lib/formato";
import { GRUPO_PADRAO } from "@/data/grupos";
import { contarVinculosEmpresas } from "@/data/vinculos-empresa";
import { descreverVinculos } from "@/lib/vinculos-empresa";
import { idsDoFormulario, type ResultadoExclusao } from "@/lib/exclusao";

const empresaSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  cnpjCpf: z
    .string()
    .transform(limparDocumento)
    .refine((d) => d.length === 14 || d.length === 11, "CNPJ com 14 ou CPF com 11 caracteres"),
  razaoSocial: z.string().trim().min(2, "Informe a razão social").max(200),
  nomeFantasia: z.string().trim().max(200).optional(),
  codigoInterno: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional()),
  cidade: z.string().trim().max(100).optional(),
  uf: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toUpperCase().length(2, "UF com 2 letras").optional()),
  municipioIbge: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\d{7}$/, "Código IBGE tem 7 dígitos").optional()),
  regimeId: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional()),
  grupo: z.string().trim().max(80).optional(),
  ativa: z.preprocess((v) => v === "on", z.boolean()),
  motivoInativacao: z.string().trim().max(255).optional(),
  endereco: z.string().trim().max(200).optional(),
  numero: z.string().trim().max(20).optional(),
  complemento: z.string().trim().max(100).optional(),
  bairro: z.string().trim().max(100).optional(),
  cep: z.preprocess((v) => (typeof v === "string" ? v.replace(/\D/g, "") : v), z.union([z.literal(""), z.string().length(8, "CEP com 8 dígitos")]).optional()),
  inscricaoEstadual: z.string().trim().max(40).optional(),
  ieIsenta: z.preprocess((v) => v === "on", z.boolean()),
  inscricaoMunicipal: z.string().trim().max(40).optional(),
  dataInscricaoMunicipal: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  nire: z.string().trim().max(20).optional(),
  telefones: z.string().trim().max(100).optional(),
  website: z.string().trim().max(190).optional(),
  dataAbertura: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  clienteDesde: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  clienteAte: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  observacoes: z.string().trim().max(5000).optional(),
  honorario: z.string().trim().optional(),
  tags: z.string().optional(),
  apelido: z.string().trim().max(100).optional(),
  ceiCno: z.string().trim().max(20).optional(),
  cpfResponsavel: z.preprocess((v) => (typeof v === "string" ? v.replace(/\D/g, "") : v), z.union([z.literal(""), z.string().length(11, "CPF com 11 dígitos")]).optional()),
  envioUnificado: z.preprocess((v) => v === "on", z.boolean()),
  bloquearEnvio: z.preprocess((v) => v === "on", z.boolean()),
});

/** "1.234,56" → 123456 centavos; vazio → null */
function centavos(v?: string): number | null {
  if (!v) return null;
  const n = Number(v.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export type EstadoForm = { erros?: Record<string, string>; msg?: string } | null;

export async function salvarEmpresa(_prev: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const bruto = Object.fromEntries(form.entries());
  const parsed = empresaSchema.safeParse({ ...bruto, id: bruto.id || undefined });
  if (!parsed.success) {
    const erros: Record<string, string> = {};
    for (const i of parsed.error.issues) erros[String(i.path[0])] ??= i.message;
    return { erros };
  }
  const { id, honorario, tags: tagsTexto, ...d } = parsed.data;
  const nomesTags = [...new Set((tagsTexto ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => x.slice(0, 60)))];
  if (!d.ativa && !d.motivoInativacao) return { erros: { motivoInativacao: "Informe o motivo da inativação" } };

  const obrigacaoIds = form.getAll("obrigacoes").map(Number).filter(Boolean);
  const responsaveis = [...form.entries()]
    .filter(([k, v]) => k.startsWith("resp_") && v)
    .map(([k, v]) => ({ departamentoId: Number(k.slice(5)), usuarioId: Number(v) }));

  // tudo o que vem do formulário precisa ser do mesmo escritório
  const [obrigsOk, depsOk, usersOk, regimeOk] = await Promise.all([
    obrigacaoIds.length
      ? db.select({ id: t.obrigacoes.id }).from(t.obrigacoes).where(and(inArray(t.obrigacoes.id, obrigacaoIds), eq(t.obrigacoes.escritorioId, s.escritorioId)))
      : [],
    responsaveis.length
      ? db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(inArray(t.departamentos.id, responsaveis.map((r) => r.departamentoId)), eq(t.departamentos.escritorioId, s.escritorioId)))
      : [],
    responsaveis.length
      ? db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(inArray(t.usuarios.id, responsaveis.map((r) => r.usuarioId)), eq(t.usuarios.escritorioId, s.escritorioId)))
      : [],
    d.regimeId
      ? db.select({ id: t.regimesTributarios.id }).from(t.regimesTributarios).where(and(eq(t.regimesTributarios.id, d.regimeId), eq(t.regimesTributarios.escritorioId, s.escritorioId)))
      : [{ id: 0 }],
  ]);
  if (obrigsOk.length !== new Set(obrigacaoIds).size || depsOk.length !== new Set(responsaveis.map((r) => r.departamentoId)).size || usersOk.length !== new Set(responsaveis.map((r) => r.usuarioId)).size || regimeOk.length === 0) {
    return { msg: "Dados inválidos no formulário. Recarregue a página." };
  }

  // grupo: só os cadastrados em Grupos (ou o que a empresa já tinha, de antes do cadastro de grupos)
  const grupo = d.grupo || GRUPO_PADRAO;
  if (grupo.toLowerCase() !== GRUPO_PADRAO.toLowerCase()) {
    const [g] = await db.select({ id: t.empresaGrupos.id }).from(t.empresaGrupos).where(and(eq(t.empresaGrupos.escritorioId, s.escritorioId), eq(t.empresaGrupos.nome, grupo))).limit(1);
    const [atual] = !g && id ? await db.select({ grupo: t.empresas.grupo }).from(t.empresas).where(and(eq(t.empresas.id, id), eq(t.empresas.escritorioId, s.escritorioId))).limit(1) : [];
    if (!g && atual?.grupo !== grupo) return { erros: { grupo: "Escolha um grupo cadastrado" } };
  }

  const vazio = (x?: string) => (x ? x : null);
  const valores = {
    ...d,
    endereco: vazio(d.endereco),
    numero: vazio(d.numero),
    complemento: vazio(d.complemento),
    bairro: vazio(d.bairro),
    cep: vazio(d.cep),
    inscricaoEstadual: d.ieIsenta ? null : vazio(d.inscricaoEstadual),
    inscricaoMunicipal: vazio(d.inscricaoMunicipal),
    dataInscricaoMunicipal: vazio(d.dataInscricaoMunicipal),
    nire: vazio(d.nire),
    telefones: vazio(d.telefones),
    website: vazio(d.website),
    dataAbertura: vazio(d.dataAbertura),
    clienteDesde: vazio(d.clienteDesde),
    clienteAte: vazio(d.clienteAte),
    observacoes: vazio(d.observacoes),
    apelido: vazio(d.apelido),
    ceiCno: vazio(d.ceiCno),
    cpfResponsavel: vazio(d.cpfResponsavel),
    ...(s.perm.verHonorarios ? { honorarioCentavos: centavos(honorario) } : {}),
    nomeFantasia: d.nomeFantasia || d.razaoSocial,
    grupo,
    motivoInativacao: d.ativa ? null : d.motivoInativacao!,
    codigoInterno: d.codigoInterno ?? null,
    cidade: d.cidade || null,
    uf: d.uf ?? null,
    municipioIbge: d.municipioIbge ?? null,
    regimeId: d.regimeId ?? null,
  };

  // estado anterior, para o histórico da empresa
  const antes = id ? (await db.select().from(t.empresas).where(and(eq(t.empresas.id, id), eq(t.empresas.escritorioId, s.escritorioId))).limit(1))[0] : undefined;
  const respAntes = id ? await db.select().from(t.empresaResponsaveis).where(eq(t.empresaResponsaveis.empresaId, id)) : [];
  const obrAntes = id ? (await db.select({ id: t.empresaObrigacoes.obrigacaoId }).from(t.empresaObrigacoes).where(eq(t.empresaObrigacoes.empresaId, id))).map((x) => x.id) : [];
  let idSalvo = id;
  try {
    await db.transaction(async (tx) => {
      let empId = id;
      if (empId) {
        // filtros forçados: quem não pode abrir a empresa também não pode alterá-la mandando o id no formulário
        const [res] = await tx.update(t.empresas).set(valores).where(and(eq(t.empresas.id, empId), eq(t.empresas.escritorioId, s.escritorioId), condEmpresasRestritas(s)));
        if ((res as unknown as { affectedRows: number }).affectedRows === 0) throw new Error("NAO_ENCONTRADA");
      } else {
        const [res] = await tx.insert(t.empresas).values({ ...valores, escritorioId: s.escritorioId });
        empId = (res as unknown as { insertId: number }).insertId;
      }
      // obrigações: mantém as que ficaram (preserva a_partir_de), remove as desmarcadas, adiciona as novas
      const atuais = (await tx.select({ id: t.empresaObrigacoes.obrigacaoId }).from(t.empresaObrigacoes).where(eq(t.empresaObrigacoes.empresaId, empId!))).map((r) => r.id);
      const remover = atuais.filter((x) => !obrigacaoIds.includes(x));
      const adicionar = obrigacaoIds.filter((x) => !atuais.includes(x));
      if (remover.length) await tx.delete(t.empresaObrigacoes).where(and(eq(t.empresaObrigacoes.empresaId, empId!), inArray(t.empresaObrigacoes.obrigacaoId, remover)));
      if (adicionar.length) await tx.insert(t.empresaObrigacoes).values(adicionar.map((o) => ({ empresaId: empId!, obrigacaoId: o })));
      // tags: cria as que não existem e substitui as da empresa
      if (nomesTags.length) {
        await tx.insert(t.tags).values(nomesTags.map((nome) => ({ escritorioId: s.escritorioId, nome }))).onDuplicateKeyUpdate({ set: { nome: sql`nome` } });
      }
      const tagIds = nomesTags.length
        ? (await tx.select({ id: t.tags.id }).from(t.tags).where(and(eq(t.tags.escritorioId, s.escritorioId), inArray(t.tags.nome, nomesTags)))).map((x) => x.id)
        : [];
      await tx.delete(t.empresaTags).where(eq(t.empresaTags.empresaId, empId!));
      if (tagIds.length) await tx.insert(t.empresaTags).values(tagIds.map((tagId) => ({ empresaId: empId!, tagId })));
      // responsáveis: substitui
      await tx.delete(t.empresaResponsaveis).where(eq(t.empresaResponsaveis.empresaId, empId!));
      if (responsaveis.length) await tx.insert(t.empresaResponsaveis).values(responsaveis.map((r) => ({ empresaId: empId!, ...r })));
      idSalvo = empId;
    });
  } catch (e) {
    const msg = String((e as Error).message);
    if (msg.includes("uq_empresa_doc")) return { erros: { cnpjCpf: "Já existe uma empresa com esse documento" } };
    if (msg.includes("uq_empresa_codigo")) return { erros: { codigoInterno: "Código já usado por outra empresa" } };
    if (msg === "NAO_ENCONTRADA") return { msg: "Empresa não encontrada." };
    throw e;
  }
  await registrarHistorico(s.userId, idSalvo!, antes, valores as Record<string, unknown>, { obrAntes, obrDepois: obrigacaoIds, respAntes, respDepois: responsaveis });
  revalidatePath("/empresas");
  redirect("/empresas");
}

const ROTULOS: Record<string, string> = {
  cnpjCpf: "CNPJ/CPF", razaoSocial: "Razão social", nomeFantasia: "Nome fantasia", apelido: "Apelido", codigoInterno: "Código", cidade: "Cidade", uf: "UF",
  municipioIbge: "IBGE", regimeId: "Regime", grupo: "Grupo", endereco: "Endereço", numero: "Número", complemento: "Complemento", bairro: "Bairro", cep: "CEP",
  inscricaoEstadual: "IE", ieIsenta: "IE isenta", inscricaoMunicipal: "IM", dataInscricaoMunicipal: "Data da IM", nire: "NIRE", ceiCno: "CEI/CNO", cpfResponsavel: "CPF responsável", telefones: "Telefones",
  website: "Site", dataAbertura: "Abertura", clienteDesde: "Cliente desde", clienteAte: "Cliente até", observacoes: "Observações", honorarioCentavos: "Honorário",
  envioUnificado: "Envio unificado", bloquearEnvio: "Bloquear e-mails",
};

async function registrarHistorico(
  usuarioId: number,
  empresaId: number,
  antes: Record<string, unknown> | undefined,
  depois: Record<string, unknown>,
  x: { obrAntes: number[]; obrDepois: number[]; respAntes: { departamentoId: number; usuarioId: number }[]; respDepois: { departamentoId: number; usuarioId: number }[] },
) {
  const ev: (typeof t.empresaEventos.$inferInsert)[] = [];
  if (!antes) ev.push({ empresaId, usuarioId, acao: "criada", detalhe: null });
  else {
    const mud = Object.keys(ROTULOS)
      .filter((k) => k in depois && String(antes[k] ?? "") !== String(depois[k] ?? ""))
      .map((k) => ({ campo: ROTULOS[k], de: k === "honorarioCentavos" ? "(oculto)" : antes[k] ?? null, para: k === "honorarioCentavos" ? "(oculto)" : depois[k] ?? null }));
    if (mud.length) ev.push({ empresaId, usuarioId, acao: "alterada", detalhe: { campos: mud.slice(0, 30) } });
    if (antes.ativa !== depois.ativa) ev.push({ empresaId, usuarioId, acao: depois.ativa ? "reativada" : "inativada", detalhe: depois.ativa ? null : { motivo: depois.motivoInativacao } });
  }
  const add = x.obrDepois.filter((o) => !x.obrAntes.includes(o)), rem = x.obrAntes.filter((o) => !x.obrDepois.includes(o));
  if (add.length || rem.length) {
    const nomes = new Map((await db.select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome }).from(t.obrigacoes).where(inArray(t.obrigacoes.id, [...add, ...rem]))).map((o) => [o.id, o.nome]));
    ev.push({ empresaId, usuarioId, acao: "obrigacoes", detalhe: { incluidas: add.map((o) => nomes.get(o)), retiradas: rem.map((o) => nomes.get(o)) } });
  }
  const chave = (r: { departamentoId: number; usuarioId: number }) => `${r.departamentoId}:${r.usuarioId}`;
  if (antes && x.respAntes.map(chave).sort().join() !== x.respDepois.map(chave).sort().join()) ev.push({ empresaId, usuarioId, acao: "responsaveis", detalhe: { antes: x.respAntes.map(chave), depois: x.respDepois.map(chave) } });
  if (ev.length) await db.insert(t.empresaEventos).values(ev);
}

/**
 * Exclusão segura: apaga só as empresas sem movimento em nenhum módulo (ver lib/vinculos-empresa).
 * O cadastro delas (contatos, tags, obrigações marcadas, responsáveis, histórico) sai junto, em cascata.
 * As que têm vínculo ficam intactas e voltam listadas com o motivo.
 */
export async function excluirEmpresas(_p: ResultadoExclusao, form: FormData): Promise<ResultadoExclusao> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const ids = idsDoFormulario(form.getAll("ids"));
  if (!ids.length) return { erro: "Selecione ao menos uma empresa.", excluidas: [], bloqueadas: [] };
  const r = await db.transaction(async (tx) => {
    const empresas = await tx
      .select({ id: t.empresas.id, nome: t.empresas.razaoSocial })
      .from(t.empresas)
      .where(and(inArray(t.empresas.id, ids), eq(t.empresas.escritorioId, s.escritorioId)))
      .for("update");
    const vinculos = await contarVinculosEmpresas(empresas.map((e) => e.id), tx);
    const livres: typeof empresas = [];
    const bloqueadas: { id: number; nome: string; motivos: string[] }[] = [];
    for (const e of empresas) {
      const motivos = descreverVinculos(vinculos.get(e.id) ?? {});
      if (motivos.length) bloqueadas.push({ ...e, motivos });
      else livres.push(e);
    }
    if (livres.length) await tx.delete(t.empresas).where(and(inArray(t.empresas.id, livres.map((e) => e.id)), eq(t.empresas.escritorioId, s.escritorioId)));
    return { excluidas: livres.map((e) => e.nome), bloqueadas };
  });
  revalidatePath("/empresas");
  if (form.get("voltar") === "1" && r.excluidas.length) redirect("/empresas");
  return r;
}

/** Exclui de vez uma empresa inativa e tudo dela (demandas, arquivos, processos...). Exige digitar o CNPJ. */
export async function excluirEmpresaDefinitivo(_p: EstadoForm, form: FormData): Promise<EstadoForm> {
  const s = await exigirPermissao((p) => p.empresas >= 2 && p.configuracoes);
  const id = Number(form.get("id"));
  const [e] = await db.select().from(t.empresas).where(and(eq(t.empresas.id, id), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!e) return { msg: "Empresa não encontrada." };
  if (e.ativa) return { msg: "Inative a empresa antes de excluir." };
  if (String(form.get("confirmacao") ?? "").replace(/\D/g, "") !== e.cnpjCpf) return { msg: "Digite o CNPJ/CPF da empresa para confirmar." };
  // arquivos no disco: junta antes de apagar os registros
  const arquivos = [
    ...(await db.select({ p: t.demandaAnexos.arquivoPath }).from(t.demandaAnexos).innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId)).where(eq(t.demandas.empresaId, id))),
    ...(await db.select({ p: t.empresaArquivos.arquivoPath }).from(t.empresaArquivos).where(eq(t.empresaArquivos.empresaId, id))),
    ...(await db.select({ p: t.processoAnexos.arquivoPath }).from(t.processoAnexos).innerJoin(t.processos, eq(t.processos.id, t.processoAnexos.processoId)).where(eq(t.processos.empresaId, id))),
  ].map((x) => x.p);
  await db.delete(t.empresas).where(eq(t.empresas.id, id));
  const { removerArquivo } = await import("@/lib/arquivos");
  for (const a of arquivos) await removerArquivo(a).catch(() => undefined);
  revalidatePath("/empresas");
  redirect("/empresas?inativas=1");
}
