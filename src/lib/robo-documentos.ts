// e-Contínuo: o agente instalado no Windows envia cada documento da pasta vigiada para cá.
// Aqui o documento é reconhecido pelo template, ligado à obrigação e à demanda da empresa,
// baixado/enviado conforme a configuração, e devolvemos ao agente o caminho da cópia local.
import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db, t } from "@/db";
import { statusAberto } from "@/data/demandas";
import { baixarLeitura, enviarAnexoAgora, lerTextoPdf, registrarLeitura, type Envio } from "./leitor-servico";
import { anteriorDiaUtil, ehDiaUtil } from "./prazos";
import { sessaoDoRobo } from "./robo-guias";
import { decidirCliente, documentosNoTexto, codigosDepoisDoRotulo, type RegraCliente, type ResultadoCliente } from "./robo-cliente";
import { datasDoDocumento, escolherTemplate, limparRegras, montarCaminho } from "./robo-templates";

export interface RespostaRobo {
  id: number;
  status: (typeof t.statusRoboDoc)[number];
  mensagem: string;
  template: string | null;
  empresa: string | null;
  obrigacao: string | null;
  demandaId: number | null;
  /** Caminho relativo (dentro da pasta de cópias do agente) onde salvar o arquivo; null = não copiar. */
  copiaLocal: string | null;
}

/** Templates do sistema + os criados pelo escritório, só os ativos. */
export async function templatesAtivos(escritorioId: number) {
  const ts = await templatesDoEscritorio(escritorioId);
  return ts.filter((x) => x.ativo);
}

/**
 * Templates do sistema e do escritório como valem para o escritório: nos do sistema, a personalização
 * (regras, prioridade, ligado/desligado) guardada em robo_template_config substitui o padrão.
 */
export async function templatesDoEscritorio(escritorioId: number, id?: number) {
  const c = t.roboTemplateConfig;
  const ts = await db
    .select({ tpl: t.roboTemplates, regrasProprias: c.regrasProprias, prioridadePropria: c.prioridadePropria, inativo: c.inativo })
    .from(t.roboTemplates)
    .leftJoin(c, and(eq(c.templateId, t.roboTemplates.id), eq(c.escritorioId, escritorioId)))
    .where(and(or(isNull(t.roboTemplates.escritorioId), eq(t.roboTemplates.escritorioId, escritorioId)), id ? eq(t.roboTemplates.id, id) : undefined));
  return ts.map(({ tpl, regrasProprias, prioridadePropria, inativo }) => {
    const sistema = tpl.escritorioId === null;
    const personalizado = sistema && (regrasProprias !== null || prioridadePropria !== null);
    return {
      ...tpl,
      sistema,
      personalizado,
      ativo: sistema ? !inativo : tpl.ativo,
      prioridade: sistema ? (prioridadePropria ?? tpl.prioridade) : tpl.prioridade,
      regras: limparRegras(sistema ? (regrasProprias ?? tpl.regras) : tpl.regras),
      regrasPadrao: limparRegras(tpl.regras),
      prioridadePadrao: tpl.prioridade,
    };
  });
}

/** Regra de identificação do cliente do template (a do escritório; sem configuração = automático). */
export function regraCliente(cfg: { clienteModo?: string | null; clienteRotulo?: string | null; ignorarDocs?: string | null } | undefined, tpl: { regras: { cnpjEmissor: string[] } }): RegraCliente {
  const modo = cfg?.clienteModo === "rotulo" || cfg?.clienteModo === "codigo" ? cfg.clienteModo : "automatico";
  const ignorar = (cfg?.ignorarDocs ?? "").split(/[\s,;]+/).map((x) => x.replace(/\D/g, "")).filter((x) => x.length === 11 || x.length === 14);
  return { modo, rotulo: cfg?.clienteRotulo?.trim() || null, ignorar: [...new Set([...ignorar, ...tpl.regras.cnpjEmissor])] };
}

/** Busca no cadastro os CNPJs/CPFs e códigos do documento e decide o cliente (só "ok" sem nenhuma dúvida). */
export async function identificarClienteDoc(escritorioId: number, texto: string, regra: RegraCliente): Promise<ResultadoCliente & { nomes: string[] }> {
  const docs = documentosNoTexto(texto);
  const codigos = regra.modo === "codigo" && regra.rotulo ? codigosDepoisDoRotulo(texto, regra.rotulo) : [];
  const porDoc = new Map<string, number[]>();
  const porCodigo = new Map<string, number[]>();
  if (docs.length) {
    const rs = await db.select({ id: t.empresas.id, doc: t.empresas.cnpjCpf }).from(t.empresas).where(and(eq(t.empresas.escritorioId, escritorioId), inArray(t.empresas.cnpjCpf, docs)));
    for (const r of rs) porDoc.set(r.doc, [...(porDoc.get(r.doc) ?? []), r.id]);
  }
  if (codigos.length) {
    const rs = await db.select({ id: t.empresaCodigosDocumento.empresaId, codigo: t.empresaCodigosDocumento.codigo }).from(t.empresaCodigosDocumento).where(and(eq(t.empresaCodigosDocumento.escritorioId, escritorioId), inArray(t.empresaCodigosDocumento.codigo, codigos)));
    for (const r of rs) porCodigo.set(r.codigo, [...(porCodigo.get(r.codigo) ?? []), r.id]);
  }
  const res = decidirCliente(regra, texto, { porDoc, porCodigo });
  const nomes = res.candidatos.length ? (await db.select({ id: t.empresas.id, nome: t.empresas.razaoSocial }).from(t.empresas).where(and(eq(t.empresas.escritorioId, escritorioId), inArray(t.empresas.id, res.candidatos)))).map((x) => x.nome) : [];
  return { ...res, nomes };
}

/** Categorias em uso nos templates (do sistema e do escritório). Não há cadastro à parte: a categoria nasce com o template. */
export async function categoriasTemplates(escritorioId: number): Promise<string[]> {
  const rs = await db.selectDistinct({ c: t.roboTemplates.categoria }).from(t.roboTemplates).where(or(isNull(t.roboTemplates.escritorioId), eq(t.roboTemplates.escritorioId, escritorioId)));
  return [...new Set(["OUTROS", ...rs.map((r) => r.c)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

const MENSAGEM_ANTECIPADO = "Atenção! Pagamento precisa ser antecipado!";

export async function processarDocumentoRobo(escritorioId: number, arquivo: File, agente: string | null): Promise<RespostaRobo> {
  const buf = Buffer.from(await arquivo.arrayBuffer());
  const hash = createHash("sha256").update(buf).digest("hex");
  const base = { escritorioId, agente: agente?.slice(0, 80) || null, nomeOriginal: arquivo.name.slice(0, 255), hash };
  const resposta = async (r: Omit<RespostaRobo, "id">, extra: Partial<typeof t.roboDocumentos.$inferInsert> = {}): Promise<RespostaRobo> => {
    const [ins] = await db.insert(t.roboDocumentos).values({ ...base, ...extra, status: r.status, mensagem: r.mensagem.slice(0, 300), caminhoLocal: r.copiaLocal });
    return { id: (ins as unknown as { insertId: number }).insertId, ...r };
  };
  const vazio = { template: null, empresa: null, obrigacao: null, demandaId: null, copiaLocal: null };

  if (arquivo.type !== "application/pdf" && !arquivo.name.toLowerCase().endsWith(".pdf")) return resposta({ ...vazio, status: "erro", mensagem: "Só PDF." });

  // 1) mesmo arquivo de novo: nada a fazer
  const [igual] = await db.select({ id: t.roboDocumentos.id }).from(t.roboDocumentos).where(and(eq(t.roboDocumentos.escritorioId, escritorioId), eq(t.roboDocumentos.hash, hash), eq(t.roboDocumentos.status, "processado"))).limit(1);
  if (igual) return resposta({ ...vazio, status: "ignorado", mensagem: `Arquivo idêntico já processado (registro #${igual.id}).` });

  // 2) texto e template
  const { texto, obs } = await lerTextoPdf(buf);
  const escolha = escolherTemplate(texto, await templatesAtivos(escritorioId));
  if (escolha.empate.length) return resposta({ ...vazio, status: "conferir", mensagem: `Reconhecido por mais de um template com a mesma prioridade (${escolha.empate.map((x) => x.descricao).join(", ")}): ajuste as prioridades ou os termos. Nada foi feito.` });
  const tpl = escolha.t;
  if (!tpl) return resposta({ ...vazio, status: "sem_template", mensagem: obs ?? "Documento não reconhecido por nenhum template." });
  const [cfg] = await db.select().from(t.roboTemplateConfig).where(and(eq(t.roboTemplateConfig.escritorioId, escritorioId), eq(t.roboTemplateConfig.templateId, tpl.id)));
  const obrigIds = (await db.select({ id: t.roboTemplateObrigacoes.obrigacaoId }).from(t.roboTemplateObrigacoes).where(and(eq(t.roboTemplateObrigacoes.escritorioId, escritorioId), eq(t.roboTemplateObrigacoes.templateId, tpl.id)))).map((x) => x.id);
  const mininome = cfg?.mininome || tpl.mininome;
  const tplInfo = { template: tpl.descricao };
  if (!obrigIds.length) return resposta({ ...vazio, ...tplInfo, status: "sem_obrigacao", mensagem: "Template sem obrigação correspondente (Indefinida/Sem uso): configure em Sistema > e-Contínuo." }, { templateId: tpl.id });

  // 3) registra a leitura (grava o PDF, acha a empresa pelo CNPJ)
  const s = await sessaoDoRobo(escritorioId);
  const f = new File([buf], arquivo.name, { type: "application/pdf" });
  const lido = await registrarLeitura(s, f, "robo", { texto, obs });
  if (lido.erro || !lido.id) return resposta({ ...vazio, ...tplInfo, status: "erro", mensagem: lido.erro ?? "Falha ao registrar." }, { templateId: tpl.id });
  const leituraId = lido.id;
  // Cliente: regra do template; qualquer dúvida para aqui e fica para uma pessoa conferir (nunca envia para o cliente errado)
  const cli = await identificarClienteDoc(escritorioId, texto, regraCliente(cfg, tpl));
  const empresaId = cli.situacao === "ok" ? cli.empresaId : null;
  // competência e vencimento (com rótulo do template, se houver; sem achar, não adivinha)
  const datas = datasDoDocumento(texto, tpl);
  const g = { vencimento: datas.vencimento };
  const comp = datas.competencia;
  const regBase = { templateId: tpl.id, leituraId, competencia: comp, vencimento: g.vencimento };
  if (!empresaId || cfg?.conferirSempre || datas.problemas.length) {
    // a leitura fica no Leitor de guias sem empresa nem demanda escolhidas: uma pessoa decide
    const quem = cli.nomes.length ? ` Possíveis: ${cli.nomes.join(", ")}.` : "";
    const motivo = !empresaId ? cli.motivo : datas.problemas.length ? `Cliente identificado (${cli.nomes[0] ?? "?"}), mas ${datas.problemas.join("; ")}.` : `Cliente identificado (${cli.nomes[0] ?? "?"}), mas o template está configurado para sempre conferir.`;
    await db.update(t.leiturasGuia).set({ tipoGuia: mininome.slice(0, 40), empresaId: null, demandaId: null, competencia: comp, observacao: `e-Contínuo: ${motivo}${empresaId ? "" : quem}`.slice(0, 255) }).where(eq(t.leiturasGuia.id, leituraId));
    const status = cli.situacao === "nao_encontrado" ? "sem_empresa" : "conferir";
    return resposta({ ...vazio, ...tplInfo, status, mensagem: `${motivo}${empresaId ? "" : quem} Nada foi enviado; a guia ficou no Leitor de guias para conferir.` }, regBase);
  }
  await db.update(t.leiturasGuia).set({ tipoGuia: mininome.slice(0, 40), empresaId, competencia: comp, ...(lido.empresaId === empresaId ? {} : { demandaId: null }) }).where(eq(t.leiturasGuia.id, leituraId));

  const [emp] = await db.select({ nome: t.empresas.razaoSocial, cnpj: t.empresas.cnpjCpf, uf: t.empresas.uf, ibge: t.empresas.municipioIbge }).from(t.empresas).where(eq(t.empresas.id, empresaId));

  // 4) vencimento antecipado para dia útil
  let vencimento = g.vencimento;
  let comentario: string | null = null;
  if (cfg?.anteciparVencimento && vencimento) {
    const fer = await db.select({ data: t.feriados.data, abr: t.feriados.abrangencia, uf: t.feriados.uf, ibge: t.feriados.municipioIbge }).from(t.feriados).where(and(eq(t.feriados.data, vencimento)));
    const valem = new Set(fer.filter((x) => x.abr === "nacional" || (x.abr === "estadual" && x.uf === emp.uf) || (x.abr === "municipal" && x.ibge === emp.ibge)).map((x) => x.data));
    // para recuar vários dias, carrega os feriados dos 10 dias anteriores também
    const op = { sabadoUtil: false, feriados: valem };
    if (!ehDiaUtil(vencimento, op)) {
      const todos = await db.select({ data: t.feriados.data, abr: t.feriados.abrangencia, uf: t.feriados.uf, ibge: t.feriados.municipioIbge }).from(t.feriados);
      const set = new Set(todos.filter((x) => x.abr === "nacional" || (x.abr === "estadual" && x.uf === emp.uf) || (x.abr === "municipal" && x.ibge === emp.ibge)).map((x) => x.data));
      vencimento = anteriorDiaUtil(vencimento, { sabadoUtil: false, feriados: set });
      comentario = cfg.mensagemAntecipado || MENSAGEM_ANTECIPADO;
      await db.update(t.leiturasGuia).set({ vencimento }).where(eq(t.leiturasGuia.id, leituraId));
    }
  }

  // 5) demanda: da competência do documento (qualquer situação) ou a próxima em aberto
  const cols = { id: t.demandas.id, status: t.demandas.status, obrigacaoId: t.demandas.obrigacaoId, obrigacao: t.obrigacoes.nome, departamento: t.departamentos.nome };
  const consulta = db.select(cols).from(t.demandas).innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId)).innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId));
  const daEmpresa = and(eq(t.demandas.escritorioId, escritorioId), eq(t.demandas.empresaId, empresaId), inArray(t.demandas.obrigacaoId, obrigIds));
  let ds = comp ? await consulta.where(and(daEmpresa, eq(t.demandas.competencia, comp))).orderBy(asc(t.demandas.prazoLegal)) : await consulta.where(and(daEmpresa, statusAberto())).orderBy(asc(t.demandas.prazoLegal)).limit(1);
  let d = ds.find((x) => x.status === "pendente" || x.status === "justificada") ?? ds[0];

  const [ob0] = await db.select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome, departamento: t.departamentos.nome }).from(t.obrigacoes).innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId)).where(inArray(t.obrigacoes.id, obrigIds)).orderBy(asc(t.obrigacoes.id)).limit(1);
  const caminho = (dep: string) => (cfg?.copiaLocal ?? true) ? montarCaminho(cfg?.caminhoLocal, { empresa: emp.nome, cnpj: emp.cnpj, departamento: dep, tipo: mininome, competencia: comp, nome: arquivo.name }) : null;
  const info = (x: { obrigacao: string; departamento: string; id?: number }) => ({ ...tplInfo, empresa: emp.nome, obrigacao: x.obrigacao, copiaLocal: caminho(x.departamento) });

  if (!d) {
    if ((cfg?.semDemanda ?? "ignora") === "ignora")
      return resposta({ ...info({ obrigacao: ob0.nome, departamento: ob0.departamento }), demandaId: null, status: "sem_demanda", mensagem: "Sem demanda desta obrigação para a competência; a guia ficou no Leitor de guias." }, { ...regBase, empresaId, obrigacaoId: ob0.id, vencimento });
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const prazo = vencimento ?? hoje;
    const [nova] = await db.insert(t.demandas).values({ escritorioId, empresaId, obrigacaoId: ob0.id, competencia: comp ?? `${hoje.slice(0, 7)}-01`, prazoLegal: prazo, prazoTecnico: prazo, avulsa: true, comentarioInterno: "Criada pelo e-Contínuo." });
    const novaId = (nova as unknown as { insertId: number }).insertId;
    await db.insert(t.demandaEventos).values({ demandaId: novaId, usuarioId: null, acao: "gerada", detalhe: { via: "e-Contínuo", arquivo: arquivo.name } });
    d = { id: novaId, status: "pendente", obrigacaoId: ob0.id, obrigacao: ob0.nome, departamento: ob0.departamento };
    ds = [d];
  }

  const [cfgEsc] = await db.select({ envio: t.configuracoes.envioPadrao }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  const envio: Envio = cfg?.enviaEmail ? (cfgEsc?.envio && cfgEsc.envio !== "nao" ? cfgEsc.envio : "imediato") : "nao";
  const reg = { ...regBase, empresaId, obrigacaoId: d.obrigacaoId, demandaId: d.id, vencimento };

  // 6a) demanda em aberto: anexa e dá a baixa
  if (d.status === "pendente" || d.status === "justificada") {
    const b = await baixarLeitura(s, leituraId, d.id, envio, comentario);
    return resposta({ ...info(d), demandaId: d.id, status: b.ok ? "processado" : "erro", mensagem: b.msg }, reg);
  }

  // 6b) demanda já entregue: é um reenvio
  const modo = cfg?.aoReenviar ?? "ignora";
  if (modo === "ignora") {
    await db.update(t.leiturasGuia).set({ status: "descartada", demandaId: d.id, observacao: "Reenvio ignorado pelo e-Contínuo." }).where(eq(t.leiturasGuia.id, leituraId));
    return resposta({ ...info(d), demandaId: d.id, status: "ignorado", mensagem: `Demanda #${d.id} já entregue; reenvio ignorado (configuração do template).` }, reg);
  }
  const [l] = await db.select().from(t.leiturasGuia).where(eq(t.leiturasGuia.id, leituraId));
  if (modo === "reprocessa_substitui") await db.delete(t.demandaAnexos).where(eq(t.demandaAnexos.demandaId, d.id));
  const [an] = await db.insert(t.demandaAnexos).values({ demandaId: d.id, arquivoPath: l.arquivoPath, nomeOriginal: l.nomeOriginal, mime: "application/pdf", tamanhoBytes: l.tamanhoBytes, vencimento, comentarioCliente: comentario, envio, envioStatus: envio === "nao" ? "nao_enviar" : "na_fila", enviadoPor: s.userId });
  const anexoId = (an as unknown as { insertId: number }).insertId;
  await db.insert(t.demandaEventos).values({ demandaId: d.id, usuarioId: s.userId, acao: "anexo_incluido", detalhe: { arquivo: l.nomeOriginal, via: "e-Contínuo (reenvio)", substituiu: modo === "reprocessa_substitui" } });
  await db.update(t.leiturasGuia).set({ status: "baixada", demandaId: d.id }).where(eq(t.leiturasGuia.id, leituraId));
  let msg = `Reenvio anexado à demanda #${d.id}${modo === "reprocessa_substitui" ? " (anexos anteriores substituídos)" : ""}.`;
  if (envio === "imediato") {
    const erro = await enviarAnexoAgora(s, d.id, anexoId);
    msg += erro ? ` E-mail falhou: ${erro}` : " E-mail enviado.";
  } else if (envio !== "nao") msg += " Na fila de envio.";
  return resposta({ ...info(d), demandaId: d.id, status: "processado", mensagem: msg }, reg);
}

/** Últimos documentos tratados pelo robô (consulta). */
export async function documentosDoRobo(escritorioId: number, filtro: { status?: string; q?: string }, pagina: number, porPagina = 50) {
  const conds = [eq(t.roboDocumentos.escritorioId, escritorioId)];
  if (filtro.status && (t.statusRoboDoc as readonly string[]).includes(filtro.status)) conds.push(eq(t.roboDocumentos.status, filtro.status as (typeof t.statusRoboDoc)[number]));
  const linhas = await db
    .select({ d: t.roboDocumentos, template: t.roboTemplates.descricao, empresa: t.empresas.razaoSocial, obrigacao: t.obrigacoes.nome })
    .from(t.roboDocumentos)
    .leftJoin(t.roboTemplates, eq(t.roboTemplates.id, t.roboDocumentos.templateId))
    .leftJoin(t.empresas, eq(t.empresas.id, t.roboDocumentos.empresaId))
    .leftJoin(t.obrigacoes, eq(t.obrigacoes.id, t.roboDocumentos.obrigacaoId))
    .where(and(...conds))
    .orderBy(desc(t.roboDocumentos.id))
    .limit(porPagina + 1)
    .offset((pagina - 1) * porPagina);
  const q = filtro.q?.trim().toLowerCase();
  const filtradas = q ? linhas.filter((x) => [x.d.nomeOriginal, x.template, x.empresa, x.obrigacao].some((v) => v?.toLowerCase().includes(q))) : linhas;
  return { linhas: filtradas.slice(0, porPagina), temMais: linhas.length > porPagina };
}
