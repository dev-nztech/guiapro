// Leitor de guias: grava o PDF, lê os dados, encontra empresa e demanda, e dá a baixa.
import { readFile } from "node:fs/promises";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "@/data/sessao";
import { condVisibilidade, estaAberta, obterDemandaDetalhe, statusAberto } from "@/data/demandas";
import { caminhoAbsoluto, salvarArquivo, validarArquivo } from "./arquivos";
import { enviarGuia } from "./email";
import { competencia, dataCurta } from "./formato";
import { escolherDemanda, lerDadosGuia, pontuarDemanda, type DadosGuia } from "./guia-leitor";
import { montarEmail } from "./modelos-email";
import { extrairTextoPdf } from "./pdf-texto";
import { MAX_TENTATIVAS } from "./fila-email";
import { ocrDisponivel, ocrPdf } from "./ocr";
import { whatsappAposEnvioImediato } from "./whatsapp";

export type Envio = "nao" | "imediato" | "agendado" | "pre_agendado";

/** Demandas em aberto da empresa (visíveis ao usuário), com a pontuação contra a guia. */
export async function candidatasDaGuia(s: Sessao, empresaId: number, g: Partial<DadosGuia> & { tipo: string | null }) {
  const linhas = await db
    .select({ id: t.demandas.id, competencia: t.demandas.competencia, prazoLegal: t.demandas.prazoLegal, obrigacao: t.obrigacoes.nome, mininome: t.obrigacoes.mininome, competenciaRef: t.obrigacoes.competenciaRef })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(and(eq(t.demandas.escritorioId, s.escritorioId), eq(t.demandas.empresaId, empresaId), statusAberto(), condVisibilidade(s)))
    .orderBy(asc(t.demandas.prazoLegal))
    .limit(200);
  const dados: DadosGuia = { cnpjs: [], valorCentavos: null, vencimento: null, competencia: null, codigoBarras: null, ...g };
  return linhas.map((d) => ({ ...d, pontos: pontuarDemanda(dados, d) })).sort((a, b) => b.pontos - a.pontos || a.prazoLegal.localeCompare(b.prazoLegal));
}

/** Texto de um PDF (digital ou, se o servidor tiver OCR, escaneado) e uma observação quando não deu para ler. */
export async function lerTextoPdf(buf: Buffer): Promise<{ texto: string; obs: string | null }> {
  let texto = "";
  let obs: string | null = null;
  try {
    texto = extrairTextoPdf(buf);
    if (texto.replace(/\s/g, "").length < 20) {
      // PDF escaneado: tenta OCR (se o servidor tiver tesseract)
      texto = await ocrPdf(buf);
      if (texto.replace(/\s/g, "").length < 20) obs = (await ocrDisponivel()) ? "PDF escaneado e o OCR não conseguiu ler: preencha à mão." : "PDF escaneado (imagem): instale o OCR no servidor ou escolha a empresa e a demanda à mão.";
      else obs = "Lido por OCR: confira os dados.";
    }
  } catch (e) {
    obs = (e as Error).message.slice(0, 300);
  }
  return { texto, obs };
}

/** Recebe um PDF, lê e registra. Não dá baixa. `pre` evita ler o PDF de novo (o e-Contínuo já leu). */
export async function registrarLeitura(s: Sessao, f: File, origem: "manual" | "robo" = "manual", pre?: { texto: string; obs: string | null }): Promise<{ id?: number; erro?: string; demandaId?: number | null; empresaId?: number | null }> {
  const erro = await validarArquivo(f);
  if (erro) return { erro: `${f.name}: ${erro}` };
  if (f.type !== "application/pdf") return { erro: `${f.name}: só PDF.` };
  const buf = Buffer.from(await f.arrayBuffer());
  const lido = pre ?? (await lerTextoPdf(buf));
  const texto = lido.texto;
  let obs = lido.obs;
  const g = lerDadosGuia(texto);
  let empresaId: number | null = null;
  if (g.cnpjs.length) {
    const achadas = await db.select({ id: t.empresas.id, doc: t.empresas.cnpjCpf }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), inArray(t.empresas.cnpjCpf, g.cnpjs)));
    // só escolhe sozinho se houver exatamente uma empresa cadastrada no documento: com duas, uma pessoa decide
    const distintas = [...new Set(achadas.map((a) => a.id))];
    empresaId = distintas.length === 1 ? distintas[0] : null;
    if (distintas.length > 1 && !obs) obs = "O documento cita mais de uma empresa cadastrada: escolha a empresa à mão.";
    if (!distintas.length && !obs) obs = "CNPJ da guia não está cadastrado.";
  } else if (!obs) obs = "Não encontrei CNPJ na guia.";
  let demandaId: number | null = null;
  if (empresaId) {
    demandaId = escolherDemanda(await candidatasDaGuia(s, empresaId, g))?.id ?? null;
    if (!demandaId && !obs) obs = "Empresa encontrada; escolha a demanda.";
  }
  const rel = await salvarArquivo(f);
  const [r] = await db.insert(t.leiturasGuia).values({
    escritorioId: s.escritorioId,
    arquivoPath: rel,
    nomeOriginal: f.name.slice(0, 255),
    tamanhoBytes: f.size,
    tipoGuia: g.tipo,
    cnpj: g.cnpjs[0] ?? null,
    valorCentavos: g.valorCentavos,
    vencimento: g.vencimento,
    competencia: g.competencia,
    codigoBarras: g.codigoBarras,
    empresaId,
    demandaId,
    observacao: obs,
    origem,
    enviadoPor: origem === "robo" ? null : s.userId,
  });
  return { id: (r as unknown as { insertId: number }).insertId, demandaId, empresaId };
}

/** Envia por e-mail, agora, um anexo já gravado. Devolve mensagem de erro ou null. */
export async function enviarAnexoAgora(s: Sessao, demandaId: number, anexoId: number): Promise<string | null> {
  const d = await obterDemandaDetalhe(s, demandaId);
  const [a] = await db.select().from(t.demandaAnexos).where(and(eq(t.demandaAnexos.id, anexoId), eq(t.demandaAnexos.demandaId, demandaId)));
  if (!d || !a) return "Demanda ou anexo não encontrado.";
  if (!d.destinatarios.length) return "A empresa não tem contato com e-mail para receber guias.";
  try {
    const email = await montarEmail(s.escritorioId, "guia", {
      empresa: d.empresa,
      obrigacao: d.obrigacao,
      competencia: competencia(d.competencia, d.competenciaRef),
      vencimento: a.vencimento ? dataCurta(a.vencimento) : "",
      comentario: a.comentarioCliente ?? "",
      departamento: d.departamento,
    });
    await enviarGuia({ escritorioId: s.escritorioId, usuarioId: s.userId, empresaId: d.empresaId, para: d.destinatarios.map((c) => c.email!), assunto: email.assunto, texto: email.texto, anexos: [{ nome: a.nomeOriginal, caminho: caminhoAbsoluto(a.arquivoPath), mime: a.mime }], anexoIds: [a.id] });
    await db.update(t.demandaAnexos).set({ envioStatus: "enviado", enviadoEm: new Date(), envioTentativas: a.envioTentativas + 1 }).where(eq(t.demandaAnexos.id, a.id));
    await db.insert(t.demandaEventos).values({ demandaId, usuarioId: s.userId, acao: "anexo_enviado", detalhe: { para: d.destinatarios.map((c) => c.email) } });
    await whatsappAposEnvioImediato(s.escritorioId, demandaId, [a.id], s.userId);
    return null;
  } catch (e) {
    const msg = String((e as Error).message).slice(0, 500);
    // não desiste: volta para a fila e o cron (enviar-fila) tenta de novo, até MAX_TENTATIVAS
    const tentativas = a.envioTentativas + 1;
    const desiste = tentativas >= MAX_TENTATIVAS;
    await db.update(t.demandaAnexos).set({ envioStatus: desiste ? "falhou" : "na_fila", envioErro: msg, envioTentativas: tentativas }).where(eq(t.demandaAnexos.id, a.id));
    await db.insert(t.demandaEventos).values({ demandaId, usuarioId: s.userId, acao: "envio_falhou", detalhe: { erro: msg, novaTentativa: !desiste } });
    return desiste ? msg : `${msg} (vai tentar de novo automaticamente na fila de envio)`;
  }
}

/** Anexa a guia lida à demanda e dá a baixa (conforme a regra "baixa sem protocolo"). */
export async function baixarLeitura(s: Sessao, leituraId: number, demandaId: number, envio: Envio, comentarioCliente?: string | null): Promise<{ ok: boolean; msg: string; anexoId?: number }> {
  const [l] = await db.select().from(t.leiturasGuia).where(and(eq(t.leiturasGuia.id, leituraId), eq(t.leiturasGuia.escritorioId, s.escritorioId)));
  if (!l) return { ok: false, msg: "Leitura não encontrada." };
  if (l.status !== "pendente") return { ok: false, msg: "Esta guia já foi tratada." };
  const d = await obterDemandaDetalhe(s, demandaId);
  if (!d) return { ok: false, msg: "Demanda não encontrada ou sem acesso." };
  if (!estaAberta(d.status)) return { ok: false, msg: `A demanda #${d.id} não está mais em aberto.` };
  if (d.exigirRobo) return { ok: false, msg: "Esta obrigação só pode ser baixada por automação." };
  if (l.empresaId && d.empresaId !== l.empresaId) return { ok: false, msg: "A demanda é de outra empresa." };
  if (envio !== "nao" && !d.destinatarios.length) envio = "nao";
  try { await readFile(caminhoAbsoluto(l.arquivoPath)); } catch { return { ok: false, msg: "O arquivo da guia não está mais no disco." }; }

  const [cfg] = await db.select({ protocoloVazio: t.configuracoes.protocoloVazio, responsavelAoOk: t.configuracoes.responsavelAoOk }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1);
  const entregar = (cfg?.protocoloVazio ?? "considerar_entregue") === "considerar_entregue";

  const [res] = await db.insert(t.demandaAnexos).values({
    demandaId: d.id,
    arquivoPath: l.arquivoPath,
    nomeOriginal: l.nomeOriginal,
    mime: "application/pdf",
    tamanhoBytes: l.tamanhoBytes,
    vencimento: l.vencimento,
    comentarioCliente: comentarioCliente || null,
    envio,
    envioStatus: envio === "nao" ? "nao_enviar" : "na_fila",
    enviadoPor: s.userId,
  });
  const anexoId = (res as unknown as { insertId: number }).insertId;
  await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "anexo_incluido", detalhe: { arquivo: l.nomeOriginal, via: "leitor de guias" } });
  if (entregar) {
    const r = await db
      .update(t.demandas)
      .set({ status: "entregue", protocolo: "OK", entregueEm: new Date(), entreguePor: s.userId, ...(cfg?.responsavelAoOk === "quem_baixou" ? { responsavelId: s.userId } : {}) })
      .where(and(eq(t.demandas.id, d.id), statusAberto()));
    if ((r as unknown as [{ affectedRows: number }])[0].affectedRows > 0)
      await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "entregue", detalhe: { protocolo: "OK", via: "leitor de guias" } });
  }
  await db.update(t.leiturasGuia).set({ status: "baixada", demandaId: d.id, empresaId: d.empresaId }).where(eq(t.leiturasGuia.id, l.id));
  let aviso = "";
  if (envio === "imediato") {
    const erro = await enviarAnexoAgora(s, d.id, anexoId);
    if (erro) aviso = ` E-mail falhou: ${erro}`;
  } else if (envio !== "nao") aviso = " Guia na fila de envio.";
  return { ok: !aviso.includes("falhou"), anexoId, msg: `${d.obrigacao} de ${d.empresa}: ${entregar ? "baixa registrada" : "guia anexada"}.${aviso}` };
}
