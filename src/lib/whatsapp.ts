// WhatsApp Business Platform (Cloud API da Meta), com a conta do próprio escritório.
//
// Credenciais na TELA (Configurações > Integrações), por escritório, na tabela whatsapp_conta:
//   token permanente (cifrado com AES-256-GCM / CHAVE_CIFRA, nunca volta ao navegador),
//   id do número (phone_number_id), id da conta WhatsApp Business (WABA, opcional: lista e confere modelos)
//   e versão da API. Cada tipo de envio usa um modelo aprovado (whatsapp_modelos).
import { readFile } from "node:fs/promises";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, t } from "@/db";
import { caminhoAbsoluto } from "./arquivos";
import { decifrar } from "./cifra";
import { competencia, dataCurta } from "./formato";
import { conferirModelo, defTipo, valorVariavel, type ModeloMeta, type TipoWhatsapp } from "./whatsapp-tipos";

export interface CredWa { token: string; numeroId: string; contaId: string | null; versao: string }

/** Credenciais do escritório (token decifrado). undefined = WhatsApp não configurado. */
export async function credenciaisWhatsapp(escritorioId: number): Promise<CredWa | undefined> {
  const [c] = await db.select().from(t.whatsappConta).where(eq(t.whatsappConta.escritorioId, escritorioId)).limit(1);
  if (!c) return undefined;
  try {
    return { token: decifrar(c.tokenCifrado), numeroId: c.phoneNumberId, contaId: c.businessAccountId, versao: c.apiVersao || "v21.0" };
  } catch {
    return undefined; // CHAVE_CIFRA trocada: precisa informar o token de novo
  }
}

export async function whatsappConfigurado(escritorioId: number): Promise<boolean> {
  return Boolean(await credenciaisWhatsapp(escritorioId));
}

const graph = (c: CredWa, caminho: string) => `https://graph.facebook.com/${c.versao}/${caminho}`;

async function chamar<T = Record<string, unknown>>(c: CredWa, url: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  const corpo = (await r.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_data?: { details?: string } } };
  if (!r.ok) {
    const det = corpo.error?.error_data?.details ?? corpo.error?.message ?? "erro desconhecido";
    const msg = `WhatsApp ${r.status}${corpo.error?.code ? ` (#${corpo.error.code})` : ""}: ${det}`;
    throw new Error(c.token ? msg.split(c.token).join("***") : msg); // nunca devolve o token
  }
  return corpo as T;
}

// ---------------- Conexão e modelos ----------------

export interface ResultadoTeste {
  ok: boolean;
  erro?: string;
  numero?: { exibicao: string; nome: string; qualidade?: string; statusNome?: string };
  conta?: boolean; // id da conta WhatsApp Business informado
  modelos?: { nome: string; idioma: string; status: string; categoria?: string }[];
  erroModelos?: string;
}

/** Testa token + número e, se houver WABA, lista os modelos. Não envia mensagem a ninguém. */
export async function testarConexaoWhatsapp(c: CredWa | undefined): Promise<ResultadoTeste> {
  if (!c) return { ok: false, erro: "Informe o token e o id do número." };
  if (!/^\d{5,30}$/.test(c.numeroId)) return { ok: false, erro: "Id do número inválido (só dígitos)." };
  try {
    const n = await chamar<{ display_phone_number?: string; verified_name?: string; quality_rating?: string; name_status?: string }>(
      c,
      graph(c, `${c.numeroId}?fields=display_phone_number,verified_name,quality_rating,name_status`),
    );
    const res: ResultadoTeste = {
      ok: true,
      numero: { exibicao: n.display_phone_number ?? "?", nome: n.verified_name ?? "?", qualidade: n.quality_rating, statusNome: n.name_status },
      conta: Boolean(c.contaId),
    };
    if (c.contaId) {
      try {
        res.modelos = (await listarModelosMeta(c)).map((m) => ({ nome: m.name, idioma: m.language, status: m.status, categoria: m.category }));
      } catch (e) {
        res.erroModelos = (e as Error).message.slice(0, 300);
      }
    }
    return res;
  } catch (e) {
    return { ok: false, erro: (e as Error).message.slice(0, 300) };
  }
}

export async function listarModelosMeta(c: CredWa): Promise<ModeloMeta[]> {
  if (!c.contaId || !/^\d{5,30}$/.test(c.contaId)) throw new Error("Id da conta WhatsApp Business ausente ou inválido.");
  const todos: ModeloMeta[] = [];
  let url: string | undefined = graph(c, `${c.contaId}/message_templates?fields=name,language,status,category,parameter_format,components&limit=200`);
  for (let pag = 0; url && pag < 10; pag++) {
    const r: { data?: ModeloMeta[]; paging?: { next?: string } } = await chamar(c, url);
    todos.push(...(r.data ?? []));
    // só segue "next" se for a própria Graph API (o token vai no cabeçalho)
    url = r.paging?.next?.startsWith("https://graph.facebook.com/") ? r.paging.next : undefined;
  }
  return todos;
}

/** Confere um modelo na Meta para o tipo. Sem o id da conta não dá para conferir (devolve null). */
export async function conferirNaMeta(escritorioId: number, tipo: TipoWhatsapp, template: string, idioma: string) {
  const def = defTipo(tipo)!;
  const c = await credenciaisWhatsapp(escritorioId);
  if (!c?.contaId) return null;
  const m = (await listarModelosMeta(c)).find((x) => x.name === template && x.language === idioma);
  const r = conferirModelo(def, m, idioma);
  const corpo = m?.components.find((x) => x.type === "BODY")?.text ?? "";
  const variaveis = [...new Set([...corpo.matchAll(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/g)].map((x) => x[1]))];
  return { ...r, variaveis };
}

// ---------------- Envio ----------------

async function subirDocumento(c: CredWa, caminho: string, nome: string, mime: string): Promise<string> {
  const form = new FormData();
  form.set("messaging_product", "whatsapp");
  form.set("type", mime);
  form.set("file", new Blob([await readFile(caminho)], { type: mime }), nome);
  const r = await chamar<{ id?: string }>(c, graph(c, `${c.numeroId}/media`), { method: "POST", body: form });
  if (!r.id) throw new Error("WhatsApp não devolveu o id do arquivo.");
  return r.id;
}

interface Modelo { template: string; idioma: string; formato: "posicional" | "nomeado"; variaveis: string | null; ativo: boolean }

function montarComponentes(tipo: TipoWhatsapp, mod: Modelo, valores: Record<string, unknown>, doc?: { mediaId: string; nome: string }) {
  const def = defTipo(tipo)!;
  // nomeado: só as variáveis que o modelo usa (a Meta recusa parâmetro a mais); posicional: todas, na ordem
  const usados = mod.formato === "nomeado" && mod.variaveis ? mod.variaveis.split(",").filter(Boolean) : def.variaveis.map((v) => v.nome);
  const parametros = usados.map((nome) =>
    mod.formato === "nomeado" ? { type: "text", parameter_name: nome, text: valorVariavel(valores[nome]) } : { type: "text", text: valorVariavel(valores[nome]) },
  );
  const componentes: unknown[] = [];
  if (def.documento && doc) componentes.push({ type: "header", parameters: [{ type: "document", document: { id: doc.mediaId, filename: doc.nome } }] });
  if (parametros.length) componentes.push({ type: "body", parameters: parametros });
  return componentes;
}

async function enviarMensagem(c: CredWa, para: string, mod: Modelo, componentes: unknown[]): Promise<string | null> {
  const r = await chamar<{ messages?: { id: string }[] }>(c, graph(c, `${c.numeroId}/messages`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: para, type: "template", template: { name: mod.template, language: { code: mod.idioma }, components: componentes } }),
  });
  return r.messages?.[0]?.id ?? null;
}

export async function modeloDoTipo(escritorioId: number, tipo: TipoWhatsapp): Promise<Modelo | undefined> {
  const [m] = await db
    .select({ template: t.whatsappModelos.template, idioma: t.whatsappModelos.idioma, formato: t.whatsappModelos.formato, variaveis: t.whatsappModelos.variaveis, ativo: t.whatsappModelos.ativo })
    .from(t.whatsappModelos)
    .where(and(eq(t.whatsappModelos.escritorioId, escritorioId), eq(t.whatsappModelos.tipo, tipo)))
    .limit(1);
  return m;
}

/** O tipo está ligado para envio automático (credenciais salvas na tela + modelo informado + "ativo")? */
export async function whatsappAutomatico(escritorioId: number, tipo: TipoWhatsapp): Promise<boolean> {
  if (!(await whatsappConfigurado(escritorioId))) return false;
  const m = await modeloDoTipo(escritorioId, tipo);
  return Boolean(m?.ativo && m.template);
}

/**
 * Envia um modelo aos contatos da empresa marcados para receber pelo WhatsApp. Registra cada tentativa.
 * `manual`: enviado pelo botão (não exige "ativo", só o modelo informado).
 */
export async function enviarWhatsappEmpresa(o: {
  escritorioId: number;
  empresaId: number;
  tipo: TipoWhatsapp;
  valores: Record<string, unknown>;
  documento?: { caminho: string; nome: string; mime: string };
  demandaId?: number | null;
  usuarioId?: number | null;
  manual?: boolean;
}): Promise<{ enviados: number; falhas: string[]; contatos: string[] }> {
  const nada = (falhas: string[] = []) => ({ enviados: 0, falhas, contatos: [] as string[] });
  const cred = await credenciaisWhatsapp(o.escritorioId);
  if (!cred) return nada(o.manual ? ["WhatsApp não configurado: informe o token e o número em Configurações > Integrações."] : []);
  const mod = await modeloDoTipo(o.escritorioId, o.tipo);
  if (!mod?.template) return nada(o.manual ? [`Informe o modelo do envio "${defTipo(o.tipo)?.rotulo}" em Configurações > Integrações.`] : []);
  if (!o.manual && !mod.ativo) return nada();
  const [emp] = await db.select({ bloquear: t.empresas.bloquearEnvio }).from(t.empresas).where(and(eq(t.empresas.id, o.empresaId), eq(t.empresas.escritorioId, o.escritorioId))).limit(1);
  if (!emp) return nada(["Empresa não encontrada."]);
  if (emp.bloquear) return nada(["Envios desativados para esta empresa."]);
  const contatos = await db
    .select({ id: t.contatos.id, nome: t.contatos.nome, whatsapp: t.contatos.whatsapp })
    .from(t.contatos)
    .where(and(eq(t.contatos.empresaId, o.empresaId), eq(t.contatos.recebeWhatsapp, true), isNotNull(t.contatos.whatsapp)));
  if (!contatos.length) return nada(o.manual ? ["Nenhum contato da empresa está marcado para receber pelo WhatsApp."] : []);

  let doc: { mediaId: string; nome: string } | undefined;
  if (defTipo(o.tipo)?.documento) {
    if (!o.documento) return nada(["Este envio precisa do arquivo da guia."]);
    try {
      doc = { mediaId: await subirDocumento(cred, o.documento.caminho, o.documento.nome, o.documento.mime), nome: o.documento.nome };
    } catch (e) {
      return nada([(e as Error).message.slice(0, 300)]);
    }
  }
  const componentes = montarComponentes(o.tipo, mod, o.valores, doc);
  let enviados = 0;
  const falhas: string[] = [];
  const ok: string[] = [];
  for (const c of contatos) {
    const base = { escritorioId: o.escritorioId, demandaId: o.demandaId ?? null, tipo: o.tipo, contatoId: c.id, telefone: c.whatsapp!, enviadoPor: o.usuarioId ?? null };
    try {
      const id = await enviarMensagem(cred, c.whatsapp!, mod, componentes);
      await db.insert(t.whatsappEnvios).values({ ...base, status: "enviado", mensagemId: id });
      enviados++;
      ok.push(c.nome);
    } catch (e) {
      const msg = (e as Error).message.slice(0, 500);
      await db.insert(t.whatsappEnvios).values({ ...base, status: "falhou", erro: msg });
      falhas.push(`${c.nome}: ${msg}`);
    }
  }
  return { enviados, falhas, contatos: ok };
}

/** Envia o anexo (guia) de uma demanda pelo WhatsApp. tipo "guia" (agora/botão) ou "guia_agendada" (fila). */
export async function enviarAnexoWhatsapp(
  escritorioId: number,
  demandaId: number,
  anexoId: number,
  usuarioId: number | null,
  opcoes: { tipo?: "guia" | "guia_agendada"; manual?: boolean } = {},
): Promise<{ enviados: number; falhas: string[] }> {
  const tipo = opcoes.tipo ?? "guia";
  const [d] = await db
    .select({ empresaId: t.demandas.empresaId, empresa: t.empresas.razaoSocial, obrigacao: t.obrigacoes.nome, competencia: t.demandas.competencia, competenciaRef: t.obrigacoes.competenciaRef, prazoLegal: t.demandas.prazoLegal })
    .from(t.demandas)
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(and(eq(t.demandas.id, demandaId), eq(t.demandas.escritorioId, escritorioId)));
  const [a] = await db.select().from(t.demandaAnexos).where(and(eq(t.demandaAnexos.id, anexoId), eq(t.demandaAnexos.demandaId, demandaId)));
  if (!d || !a) return { enviados: 0, falhas: ["Demanda ou anexo não encontrado."] };
  const r = await enviarWhatsappEmpresa({
    escritorioId,
    empresaId: d.empresaId,
    tipo,
    manual: opcoes.manual,
    demandaId,
    usuarioId,
    documento: { caminho: caminhoAbsoluto(a.arquivoPath), nome: a.nomeOriginal, mime: a.mime },
    valores: { empresa: d.empresa, obrigacao: d.obrigacao, competencia: competencia(d.competencia, d.competenciaRef), vencimento: dataCurta(a.vencimento ?? d.prazoLegal) },
  });
  if (r.enviados) await db.insert(t.demandaEventos).values({ demandaId, usuarioId, acao: "anexo_enviado", detalhe: { whatsapp: r.contatos, enviados: r.enviados } });
  return { enviados: r.enviados, falhas: r.falhas };
}

/** Depois de um envio por e-mail "agora": manda também pelo WhatsApp se o tipo "guia" estiver ativo. Nunca lança. */
export async function whatsappAposEnvioImediato(escritorioId: number, demandaId: number, anexoIds: number[], usuarioId: number | null): Promise<void> {
  try {
    if (!(await whatsappAutomatico(escritorioId, "guia"))) return;
    for (const id of anexoIds) await enviarAnexoWhatsapp(escritorioId, demandaId, id, usuarioId, { tipo: "guia" });
  } catch {
    // o e-mail já foi; a falha do WhatsApp fica registrada em whatsapp_envios
  }
}
