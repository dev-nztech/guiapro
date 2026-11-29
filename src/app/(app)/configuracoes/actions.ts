"use server";
import { conferirAssinatura } from "@/lib/assinatura-arquivo";
import { lerLimites } from "@/lib/certificados";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { conferirNaMeta, credenciaisWhatsapp, testarConexaoWhatsapp, type CredWa, type ResultadoTeste } from "@/lib/whatsapp";
import { cifrar } from "@/lib/cifra";
import { defTipo, type TipoWhatsapp } from "@/lib/whatsapp-tipos";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string> } | null;
const erros = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));

const deptoSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  nome: z.string().trim().min(2, "Informe o nome").max(80),
  responsavelPadraoId: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional()),
  horarioEnvioAgendado: z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido"),
  frequenciaEnvio: z.enum(["horario", "hora_em_hora"]).default("horario"),
  paiId: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional()),
});

export async function salvarDepartamento(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.departamentos >= 2);
  const bruto = Object.fromEntries(form.entries());
  const p = deptoSchema.safeParse({ ...bruto, id: bruto.id || undefined });
  if (!p.success) return { erros: erros(p.error) };
  const { id, ...d } = p.data;

  if (d.responsavelPadraoId) {
    const [u] = await db
      .select({ id: t.usuarios.id })
      .from(t.usuarios)
      .where(and(eq(t.usuarios.id, d.responsavelPadraoId), eq(t.usuarios.escritorioId, s.escritorioId)));
    if (!u) return { msg: "Responsável inválido." };
  }
  let paiId = d.paiId ?? null;
  if (paiId) {
    // só um nível: o pai precisa ser do escritório, não ser o próprio e não ter pai
    const [pai] = await db.select({ id: t.departamentos.id, paiId: t.departamentos.paiId }).from(t.departamentos).where(and(eq(t.departamentos.id, paiId), eq(t.departamentos.escritorioId, s.escritorioId)));
    if (!pai || pai.id === id || pai.paiId) paiId = null;
    if (id && paiId) {
      const [filho] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(eq(t.departamentos.paiId, id)).limit(1);
      if (filho) return { msg: "Este departamento já tem sub-departamentos; ele não pode ficar dentro de outro." };
    }
  }
  const valores = { nome: d.nome, paiId, responsavelPadraoId: d.responsavelPadraoId ?? null, horarioEnvioAgendado: `${d.horarioEnvioAgendado}:00`, frequenciaEnvio: d.frequenciaEnvio };
  const pedidos = [...new Set(form.getAll("gestores").map(Number).filter(Boolean))];
  const gestores = pedidos.length
    ? (await db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(inArray(t.usuarios.id, pedidos), eq(t.usuarios.escritorioId, s.escritorioId)))).map((u) => u.id)
    : [];
  try {
    let deptoId = id;
    if (id) await db.update(t.departamentos).set(valores).where(and(eq(t.departamentos.id, id), eq(t.departamentos.escritorioId, s.escritorioId)));
    else {
      const [res] = await db.insert(t.departamentos).values({ ...valores, escritorioId: s.escritorioId });
      deptoId = (res as unknown as { insertId: number }).insertId;
    }
    await db.delete(t.departamentoGestores).where(eq(t.departamentoGestores.departamentoId, deptoId!));
    if (gestores.length) await db.insert(t.departamentoGestores).values(gestores.map((usuarioId) => ({ departamentoId: deptoId!, usuarioId })));
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { erros: { nome: "Já existe um departamento com esse nome" } };
    throw e;
  }
  revalidatePath("/configuracoes");
  return { ok: true, msg: "Departamento salvo." };
}

const regimeSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  nome: z.string().trim().min(2, "Informe o nome").max(80),
  ativo: z.preprocess((v) => v === "on", z.boolean()),
});

export async function salvarRegime(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.departamentos >= 2);
  const bruto = Object.fromEntries(form.entries());
  const p = regimeSchema.safeParse({ ...bruto, id: bruto.id || undefined });
  if (!p.success) return { erros: erros(p.error) };
  const { id, ...v } = p.data;
  try {
    if (id) await db.update(t.regimesTributarios).set(v).where(and(eq(t.regimesTributarios.id, id), eq(t.regimesTributarios.escritorioId, s.escritorioId)));
    else await db.insert(t.regimesTributarios).values({ ...v, escritorioId: s.escritorioId });
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { erros: { nome: "Já existe um regime com esse nome" } };
    throw e;
  }
  revalidatePath("/configuracoes");
  return { ok: true, msg: "Regime salvo." };
}

const configSchema = z.object({
  protocoloVazio: z.enum(["considerar_entregue", "exigir_protocolo"]),
  janelaGeracaoMeses: z.coerce.number().int().min(1).max(6),
  responsavelAoOk: z.enum(["manter", "quem_baixou"]),
  envioPadrao: z.enum(["nao", "imediato", "agendado", "pre_agendado"]),
  remetenteNome: z.string().trim().max(120).transform((v) => v || null),
  remetenteEmail: z.union([z.string().trim().email("E-mail inválido"), z.literal("")]).transform((v) => v || null),
});

export async function salvarConfiguracoes(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const p = configSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: erros(p.error) };
  await db
    .insert(t.configuracoes)
    .values({ escritorioId: s.escritorioId, ...p.data })
    .onDuplicateKeyUpdate({ set: p.data });
  revalidatePath("/configuracoes");
  return { ok: true, msg: "Configurações salvas." };
}

export async function salvarIntegracoes(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const limites = lerLimites(String(form.get("certAvisoDias") ?? ""));
  const valores = { certAvisoDias: limites.join(",") };
  await db.insert(t.configuracoes).values({ escritorioId: s.escritorioId, ...valores }).onDuplicateKeyUpdate({ set: valores });
  revalidatePath("/configuracoes");
  revalidatePath("/certificados");
  return { ok: true, msg: "Integrações salvas." };
}

// ---------------- WhatsApp (credenciais e modelos na tela; token cifrado no banco) ----------------

const contaWaSchema = z.object({
  phoneNumberId: z.string().trim().regex(/^\d{5,30}$/, "Id do número: só dígitos (não é o telefone)"),
  businessAccountId: z.string().trim().regex(/^(\d{5,30})?$/, "Id da conta: só dígitos").transform((v) => v || null),
  apiVersao: z.string().trim().regex(/^v\d{1,2}\.\d$/, "Versão no formato v21.0").default("v21.0"),
  token: z.string().trim().max(1000).regex(/^[A-Za-z0-9_\-.|]*$/, "Token com caracteres inválidos").default(""),
});

/** Credenciais vindas do formulário; token em branco = usa o já salvo. */
async function credDoForm(escritorioId: number, form: FormData): Promise<{ cred?: CredWa; erros?: Record<string, string> }> {
  const p = contaWaSchema.safeParse({
    phoneNumberId: form.get("phoneNumberId") ?? "",
    businessAccountId: form.get("businessAccountId") ?? "",
    apiVersao: form.get("apiVersao") || "v21.0",
    token: form.get("token") ?? "",
  });
  if (!p.success) return { erros: erros(p.error) };
  let token = p.data.token;
  if (!token) token = (await credenciaisWhatsapp(escritorioId))?.token ?? "";
  if (!token) return { erros: { token: "Informe o token de acesso." } };
  return { cred: { token, numeroId: p.data.phoneNumberId, contaId: p.data.businessAccountId, versao: p.data.apiVersao } };
}

export async function salvarContaWhatsapp(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  if (form.get("remover") === "1") {
    await db.delete(t.whatsappConta).where(eq(t.whatsappConta.escritorioId, s.escritorioId));
    revalidatePath("/configuracoes");
    return { ok: true, msg: "Credenciais removidas: nada mais vai pelo WhatsApp." };
  }
  const { cred, erros: e } = await credDoForm(s.escritorioId, form);
  if (!cred) return { erros: e };
  const valores = {
    tokenCifrado: cifrar(cred.token),
    tokenFinal: cred.token.slice(-4),
    phoneNumberId: cred.numeroId,
    businessAccountId: cred.contaId,
    apiVersao: cred.versao,
    atualizadoPor: s.userId,
    testadoEm: null,
    numeroExibicao: null,
  };
  await db.insert(t.whatsappConta).values({ escritorioId: s.escritorioId, ...valores }).onDuplicateKeyUpdate({ set: valores });
  // já testa: quem salva quer saber se funcionou
  const teste = await testarConexaoWhatsapp(cred);
  if (teste.ok) await db.update(t.whatsappConta).set({ testadoEm: new Date(), numeroExibicao: teste.numero?.exibicao ?? null }).where(eq(t.whatsappConta.escritorioId, s.escritorioId));
  revalidatePath("/configuracoes");
  return teste.ok
    ? { ok: true, msg: `Salvo e conectado: ${teste.numero?.exibicao} (${teste.numero?.nome}).` }
    : { msg: `Salvo, mas a conexão falhou: ${teste.erro}` };
}

/** "Testar conexão" com o que está no formulário (token em branco = o salvo). Não envia mensagem. */
export async function testarWhatsapp(form: FormData): Promise<ResultadoTeste & { erros?: Record<string, string> }> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const { cred, erros: e } = await credDoForm(s.escritorioId, form);
  if (!cred) return { ok: false, erro: Object.values(e ?? {})[0] ?? "Dados inválidos.", erros: e };
  const r = await testarConexaoWhatsapp(cred);
  // marca o teste na conta salva, se for a mesma
  const salva = await credenciaisWhatsapp(s.escritorioId);
  if (r.ok && salva && salva.token === cred.token && salva.numeroId === cred.numeroId)
    await db.update(t.whatsappConta).set({ testadoEm: new Date(), numeroExibicao: r.numero?.exibicao ?? null }).where(eq(t.whatsappConta.escritorioId, s.escritorioId));
  return r;
}

export async function salvarModeloWhatsapp(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const tipo = String(form.get("tipo") ?? "") as TipoWhatsapp;
  if (!defTipo(tipo)) return { msg: "Tipo de envio inválido." };
  const template = String(form.get("template") ?? "").trim();
  const idioma = String(form.get("idioma") ?? "pt_BR").trim() || "pt_BR";
  const ativo = form.get("ativo") === "on";
  if (!template) {
    await db.delete(t.whatsappModelos).where(and(eq(t.whatsappModelos.escritorioId, s.escritorioId), eq(t.whatsappModelos.tipo, tipo)));
    revalidatePath("/configuracoes");
    return { ok: true, msg: "Modelo removido: este envio não vai pelo WhatsApp." };
  }
  if (!/^[a-z0-9_]{1,100}$/.test(template)) return { erros: { template: "Nome do modelo: só letras minúsculas, números e _" } };
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(idioma)) return { erros: { idioma: "Código do idioma, ex.: pt_BR" } };

  // confere na Meta quando a conta tem o id da conta WhatsApp Business
  let formato: "posicional" | "nomeado" = "posicional";
  let variaveis: string | null = null;
  let verificadoEm: Date | null = null;
  let aviso = " Sem o id da conta WhatsApp Business o modelo não foi conferido na Meta: confira a ordem das variáveis.";
  try {
    const c = await conferirNaMeta(s.escritorioId, tipo, template, idioma);
    if (c) {
      if (c.problemas.length) return { msg: c.problemas.join(" "), erros: { template: "Modelo incompatível" } };
      formato = c.formato;
      variaveis = c.formato === "nomeado" ? c.variaveis.join(",") : null;
      verificadoEm = new Date();
      aviso = ` Conferido na Meta: aprovado, variáveis ${formato === "nomeado" ? "nomeadas" : "numeradas"}.`;
    }
  } catch (e) {
    return { msg: `Não consegui conferir o modelo na Meta: ${(e as Error).message}` };
  }
  const valores = { template, idioma, ativo, formato, variaveis, verificadoEm };
  await db.insert(t.whatsappModelos).values({ escritorioId: s.escritorioId, tipo, ...valores }).onDuplicateKeyUpdate({ set: valores });
  revalidatePath("/configuracoes");
  return { ok: true, msg: `Salvo${ativo ? " e ativo" : " (envio automático desligado)"}.${aviso}` };
}

const modeloSchema = z.object({
  tipo: z.enum(["guia", "guias_agrupadas"]),
  assunto: z.string().trim().min(3, "Informe o assunto").max(200),
  corpo: z.string().trim().min(5, "Escreva o texto").max(5000),
});

export async function salvarModeloEmail(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  if (form.get("restaurar") === "1") {
    const tipo = form.get("tipo") === "guias_agrupadas" ? "guias_agrupadas" : "guia";
    await db.delete(t.modelosEmail).where(and(eq(t.modelosEmail.escritorioId, s.escritorioId), eq(t.modelosEmail.tipo, tipo)));
    revalidatePath("/configuracoes");
    return { ok: true, msg: "Texto padrão restaurado." };
  }
  const p = modeloSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: erros(p.error) };
  await db
    .insert(t.modelosEmail)
    .values({ escritorioId: s.escritorioId, ...p.data })
    .onDuplicateKeyUpdate({ set: { assunto: p.data.assunto, corpo: p.data.corpo } });
  revalidatePath("/configuracoes");
  return { ok: true, msg: "Modelo salvo." };
}

/** Envia agora as guias agendadas deste departamento, sem esperar o horário. */
export async function forcarEnvio(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.departamentos >= 2 || p.configuracoes);
  const id = Number(form.get("id"));
  const [d] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(eq(t.departamentos.id, id), eq(t.departamentos.escritorioId, s.escritorioId)));
  if (!d) return { msg: "Departamento não encontrado." };
  const { processarFila } = await import("@/lib/fila-email");
  const r = await processarFila(new Date(), { forcarDepartamentoId: id, escritorioId: s.escritorioId });
  const aviso = "aviso" in r ? r.aviso : undefined;
  return { ok: !aviso && r.falhas === 0, msg: aviso ?? `${r.enviados} guia(s) enviada(s) em ${r.grupos} e-mail(s)${r.falhas ? `; ${r.falhas} falha(s)` : ""}.` };
}

/** Grava o responsável padrão do departamento nas empresas ativas que não têm responsável nele. */
export async function aplicarResponsavelPadrao(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.departamentos >= 2 && p.empresas >= 2);
  const id = Number(form.get("id"));
  const [d] = await db.select().from(t.departamentos).where(and(eq(t.departamentos.id, id), eq(t.departamentos.escritorioId, s.escritorioId)));
  if (!d?.responsavelPadraoId) return { msg: "Defina e salve o responsável padrão primeiro." };
  const [r] = await db.execute(sql`INSERT IGNORE INTO empresa_responsaveis (empresa_id, departamento_id, usuario_id)
    SELECT e.id, ${id}, ${d.responsavelPadraoId} FROM empresas e WHERE e.escritorio_id = ${s.escritorioId} AND e.ativa = 1`);
  revalidatePath("/empresas");
  return { ok: true, msg: `Responsável padrão aplicado em ${(r as unknown as { affectedRows: number }).affectedRows} empresa(s) que estavam sem responsável neste departamento.` };
}

export async function salvarRegrasGerais(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const hora = (v: FormDataEntryValue | null) => (/^\d{2}:\d{2}$/.test(String(v)) ? `${v}:00` : null);
  const ini = hora(form.get("expedienteInicio")), fim = hora(form.get("expedienteFim"));
  if (!ini || !fim || ini >= fim) return { msg: "Expediente: o início deve ser antes do fim." };
  const minutos = Math.max(60, Math.min(900, Number(form.get("expedienteMinutos")) || 480));
  const valores = {
    lembreteVencDias: Math.max(0, Math.min(30, Number(form.get("lembreteVencDias")) || 0)),
    envelopeRegra: form.get("envelopeRegra") === "todos" ? ("todos" as const) : ("algum" as const),
    expedienteInicio: ini,
    expedienteFim: fim,
    expedienteMinutos: minutos,
    npsAtivo: form.get("npsAtivo") === "on",
  };
  await db.insert(t.configuracoes).values({ escritorioId: s.escritorioId, ...valores }).onDuplicateKeyUpdate({ set: valores });
  if (form.get("aplicarMinutos") === "on") await db.update(t.usuarios).set({ minutosUteisDia: minutos }).where(eq(t.usuarios.escritorioId, s.escritorioId));
  revalidatePath("/configuracoes");
  return { ok: true, msg: "Regras salvas." };
}

export async function enviarLogo(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const { removerArquivo, salvarArquivo } = await import("@/lib/arquivos");
  const [cfg] = await db.select({ logo: t.configuracoes.logoPath }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1);
  if (form.get("remover") === "1") {
    if (cfg?.logo) await removerArquivo(cfg.logo);
    await db.update(t.configuracoes).set({ logoPath: null }).where(eq(t.configuracoes.escritorioId, s.escritorioId));
    revalidatePath("/configuracoes");
    return { ok: true, msg: "Logo removido." };
  }
  const f = form.get("logo");
  if (!(f instanceof File) || !f.size) return { msg: "Escolha a imagem." };
  if (!["image/png", "image/jpeg"].includes(f.type)) return { msg: "Use PNG ou JPG." };
  if (f.size > 1024 * 1024) return { msg: "Imagem até 1 MB." };
  if (conferirAssinatura(new Uint8Array(await f.slice(0, 64).arrayBuffer()), f.type)) return { msg: "A imagem não é um PNG/JPG válido." };
  const rel = await salvarArquivo(f);
  await db.insert(t.configuracoes).values({ escritorioId: s.escritorioId, logoPath: rel }).onDuplicateKeyUpdate({ set: { logoPath: rel } });
  if (cfg?.logo) await removerArquivo(cfg.logo);
  revalidatePath("/configuracoes");
  return { ok: true, msg: "Logo salvo. Aparece no portal do cliente e nos e-mails." };
}
