import { lerDadosGuia } from "./guia-leitor";

// e-Contínuo: reconhecimento do tipo de documento por template, aprendizado a partir de PDFs de exemplo
// e montagem do caminho da cópia local. Puro (testado em robo-templates.test.ts).

export interface RegrasTemplate {
  todas: string[]; // todos estes termos precisam aparecer
  alguma: string[]; // pelo menos um destes (se a lista não estiver vazia)
  nenhuma: string[]; // nenhum destes pode aparecer
  cabecalho: string[]; // todos precisam aparecer no início da 1ª página (layout)
  cnpjEmissor: string[]; // CNPJ de quem emite o documento (concessionária, prefeitura, sistema): reforça o reconhecimento e nunca é o cliente
  minimo: number; // pontos mínimos para aceitar
  assinatura: string[]; // impressão digital do layout: frases fixas aprendidas dos exemplos
  assinaturaMin: number; // % mínimo da assinatura que precisa aparecer (50 a 100)
  rotuloCompetencia: string | null; // se definido, a competência é lida só depois deste rótulo
  rotuloVencimento: string | null; // idem para o vencimento
}

export interface TemplateRobo {
  id: number;
  descricao: string;
  categoria: string;
  prioridade: number;
  regras: RegrasTemplate;
}

/** Quantas linhas do começo do documento contam como cabeçalho. */
export const LINHAS_CABECALHO = 15;
export const PONTOS = { todas: 2, cabecalho: 3, alguma: 1, cnpjEmissor: 5, assinatura: 10 } as const;
export const ASSINATURA_MIN_PADRAO = 80;

/** Maiúsculas, sem acentos, espaços simples: compara texto de PDF/OCR sem se importar com a grafia. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n");
}

/** Texto normalizado numa linha só (termos podem quebrar linha no PDF). */
const umaLinha = (s: string) => normalizar(s).replace(/\s+/g, " ");

/**
 * Só letras e números, um espaço entre palavras e espaço nas pontas.
 * Assim "ISS" casa com a palavra ISS, mas não com "EMISSÃO"; e "PRO-LABORE" casa com "PRO LABORE".
 */
export function palavras(s: string): string {
  const p = normalizar(s).replace(/[^A-Z0-9]+/g, " ").trim();
  return p ? ` ${p} ` : "";
}

/** Um termo pode ter alternativas separadas por "|": "ISS|ISSQN|IMPOSTO SOBRE SERVICOS". */
export function termoCasa(textoPalavras: string, termo: string): boolean {
  return termo.split("|").some((alt) => {
    const p = palavras(alt);
    return p !== "" && textoPalavras.includes(p);
  });
}

export function cnpjValido(d: string): boolean {
  if (!/^\d{14}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** CNPJs válidos (só dígitos) na ordem em que aparecem. */
export function lerCnpjs(texto: string): string[] {
  const out: string[] = [];
  for (const m of texto.matchAll(/\b(\d{2})\.?(\d{3})\.?(\d{3})\/?(\d{4})-?(\d{2})\b/g)) {
    const d = m.slice(1).join("");
    if (cnpjValido(d) && !out.includes(d)) out.push(d);
  }
  return out;
}

/** O documento já preparado para comparar (feito uma vez por PDF). */
export interface DocPreparado {
  tudo: string;
  cabecalho: string;
  cnpjs: string[];
}

export function prepararTexto(texto: string): DocPreparado {
  const linhas = normalizar(texto).split("\n").filter((l) => l.trim());
  return { tudo: palavras(texto), cabecalho: palavras(linhas.slice(0, LINHAS_CABECALHO).join("\n")), cnpjs: lerCnpjs(texto) };
}

const lista = (v: unknown, max = 30) => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean).slice(0, max);

export function limparRegras(r: Partial<RegrasTemplate> | null | undefined): RegrasTemplate {
  const cnpjs = lista(r?.cnpjEmissor, 10).map((x) => x.replace(/\D/g, "")).filter((x) => x.length === 14 || x.length === 11);
  const minimo = Math.round(Number(r?.minimo));
  return {
    todas: lista(r?.todas),
    alguma: lista(r?.alguma),
    nenhuma: lista(r?.nenhuma),
    cabecalho: lista(r?.cabecalho, 10),
    cnpjEmissor: [...new Set(cnpjs)],
    minimo: Number.isFinite(minimo) && minimo >= 1 ? Math.min(minimo, 200) : 1,
    assinatura: lista(r?.assinatura, 80),
    assinaturaMin: Math.max(50, Math.min(100, Math.round(Number(r?.assinaturaMin)) || ASSINATURA_MIN_PADRAO)),
    rotuloCompetencia: String(r?.rotuloCompetencia ?? "").trim().slice(0, 80) || null,
    rotuloVencimento: String(r?.rotuloVencimento ?? "").trim().slice(0, 80) || null,
  };
}

export interface Avaliacao {
  ok: boolean;
  pontos: number;
  casados: string[];
  faltando: string[];
  bloqueio: string | null;
}

/** Confere um template contra o documento e explica o resultado. */
export function avaliarRegras(doc: DocPreparado, r: RegrasTemplate): Avaliacao {
  const casados: string[] = [];
  const faltando: string[] = [];
  const temTermos = r.todas.length + r.alguma.length + r.cabecalho.length + r.assinatura.length > 0;
  if (!temTermos && !r.cnpjEmissor.length) return { ok: false, pontos: 0, casados, faltando: ["template sem termos"], bloqueio: null };

  const bloq = r.nenhuma.find((x) => termoCasa(doc.tudo, x));
  let pontos = 0;
  for (const x of r.todas) {
    if (termoCasa(doc.tudo, x)) { casados.push(x); pontos += PONTOS.todas; } else faltando.push(x);
  }
  for (const x of r.cabecalho) {
    if (termoCasa(doc.cabecalho, x)) { casados.push(`${x} (cabeçalho)`); pontos += PONTOS.cabecalho; } else faltando.push(`${x} (no cabeçalho)`);
  }
  const algumas = r.alguma.filter((x) => termoCasa(doc.tudo, x));
  casados.push(...algumas);
  pontos += algumas.length * PONTOS.alguma;
  if (r.alguma.length && !algumas.length) faltando.push(`um de: ${r.alguma.join(", ")}`);
  if (r.assinatura.length) {
    // layout: quantas frases fixas da assinatura aparecem; abaixo do mínimo, não é este documento
    const achadas = r.assinatura.filter((x) => termoCasa(doc.tudo, x)).length;
    const pct = Math.round((achadas / r.assinatura.length) * 100);
    if (pct >= r.assinaturaMin) { casados.push(`layout ${pct}% (${achadas}/${r.assinatura.length})`); pontos += Math.round((PONTOS.assinatura * pct) / 100); }
    else faltando.push(`layout ${pct}% (${achadas}/${r.assinatura.length}), mínimo ${r.assinaturaMin}%`);
  }
  const emissor = r.cnpjEmissor.filter((c) => doc.cnpjs.includes(c));
  if (emissor.length) { casados.push(`CNPJ do emissor ${emissor[0]}`); pontos += PONTOS.cnpjEmissor; } else if (!temTermos) faltando.push("CNPJ do emissor");

  let ok = !bloq && !faltando.length;
  if (ok && pontos < r.minimo) { ok = false; faltando.push(`pontuação ${pontos} abaixo do mínimo ${r.minimo}`); }
  return { ok, pontos: ok ? pontos : 0, casados, faltando, bloqueio: bloq ?? null };
}

/** Compatível com a versão anterior: quantos pontos (0 = não casou). */
export function casarRegras(texto: string, r: RegrasTemplate): number {
  return avaliarRegras(prepararTexto(texto), r).pontos;
}

/** Todos os templates avaliados: os reconhecidos primeiro (na ordem de escolha), depois os que chegaram perto. */
export function avaliarTemplates<T extends TemplateRobo>(texto: string, templates: T[]): (Avaliacao & { t: T })[] {
  const doc = prepararTexto(texto);
  return templates
    .map((t) => ({ t, ...avaliarRegras(doc, t.regras) }))
    .sort((a, b) => Number(b.ok) - Number(a.ok) || (a.ok ? b.t.prioridade - a.t.prioridade || b.pontos - a.pontos || a.t.id - b.t.id : b.casados.length - a.casados.length || a.faltando.length - b.faltando.length));
}

export interface Escolha<T> {
  t: T | null;
  /** templates reconhecidos empatados na maior prioridade: ninguém é escolhido, uma pessoa decide */
  empate: T[];
  avaliacoes: (Avaliacao & { t: T })[];
}

/**
 * Escolhe o template pela maior prioridade. Se dois ou mais reconhecem o documento com a mesma prioridade,
 * não escolhe (antes o desempate era por pontos/id, sem ninguém saber): o documento vai para conferência.
 */
export function escolherTemplate<T extends TemplateRobo>(texto: string, templates: T[]): Escolha<T> {
  const avaliacoes = avaliarTemplates(texto, templates);
  const ok = avaliacoes.filter((a) => a.ok);
  if (!ok.length) return { t: null, empate: [], avaliacoes };
  const topo = ok.filter((a) => a.t.prioridade === ok[0].t.prioridade);
  if (topo.length > 1) return { t: null, empate: topo.map((a) => a.t), avaliacoes };
  return { t: ok[0].t, empate: [], avaliacoes };
}

/** O template escolhido, ou null (nenhum ou empate). */
export function identificarTemplate<T extends TemplateRobo>(texto: string, templates: T[]): T | null {
  return escolherTemplate(texto, templates).t;
}

// ---------------- dados depois de um rótulo ----------------

/** Regex do rótulo que tolera pontuação e quebras: "CNPJ/CPF do cliente:" casa com "CNPJ CPF DO CLIENTE". */
export function reRotulo(rotulo: string): RegExp | null {
  const ps = palavras(rotulo).trim().split(" ").filter(Boolean);
  if (!ps.length) return null;
  return new RegExp(`(?<![A-Z0-9])${ps.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^A-Z0-9]+")}(?![A-Z0-9])`, "g");
}

/** Trechos (texto normalizado numa linha) logo depois de cada ocorrência do rótulo. */
export function trechosDepoisDoRotulo(texto: string, rotulo: string, alcance = 80): string[] {
  const re = reRotulo(rotulo);
  if (!re) return [];
  const t = umaLinha(texto);
  return [...t.matchAll(re)].map((m) => t.slice(m.index + m[0].length, m.index + m[0].length + alcance));
}

const MESES_NOME: Record<string, number> = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
const ISO = (a: number, m: number, d = 1) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && a >= 2000 && a <= 2100 ? `${a}-${pad(m)}-${pad(d)}` : null);

/**
 * A primeira data logo depois do rótulo (até 40 caracteres).
 * competência → AAAA-MM-01 (aceita MM/AAAA, DD/MM/AAAA, JAN/2026, JANEIRO DE 2026); vencimento → AAAA-MM-DD.
 * null quando o rótulo não existe ou não há data perto dele.
 */
export function lerDataDepoisDoRotulo(texto: string, rotulo: string, tipo: "competencia" | "vencimento"): string | null {
  for (const tr of trechosDepoisDoRotulo(texto, rotulo, 40)) {
    const dma = /^\D{0,20}?(\d{2})[/.-](\d{2})[/.-](\d{4})\b/.exec(tr);
    if (dma) {
      const v = tipo === "vencimento" ? ISO(Number(dma[3]), Number(dma[2]), Number(dma[1])) : ISO(Number(dma[3]), Number(dma[2]));
      if (v) return v;
    }
    if (tipo === "competencia") {
      const ma = /^\D{0,20}?\b(\d{2})[/.-](\d{4})\b/.exec(tr);
      if (ma) { const v = ISO(Number(ma[2]), Number(ma[1])); if (v) return v; }
      const nome = /^[^A-Z]{0,20}?\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*\.?\s*(?:\/|DE|-)?\s*(\d{4})\b/.exec(tr);
      if (nome) { const v = ISO(Number(nome[2]), MESES_NOME[nome[1]]); if (v) return v; }
    }
  }
  return null;
}

// ---------------- aprender com PDFs de exemplo ----------------

/** Palavras que aparecem em qualquer documento: uma frase feita só delas não identifica nada. */
const GENERICAS = new Set(
  "A O AS OS DE DA DO DAS DOS E EM NA NO NAS NOS PARA POR COM SEM AO AOS UM UMA N NO NR NUM NUMERO DATA VALOR VALORES TOTAL TOTAIS NOME ENDERECO BAIRRO CIDADE MUNICIPIO ESTADO UF CEP TELEFONE FONE EMAIL E-MAIL SITE CNPJ CPF CNPJ/CPF INSCRICAO PAGINA PAG FOLHA FL VENCIMENTO EMISSAO REFERENCIA MES ANO PERIODO CODIGO COD DESCRICAO QTD QUANTIDADE UNIDADE OBSERVACAO OBSERVACOES OBS ASSINATURA LOCAL HORA SIM NAO DOCUMENTO".split(" "),
);
/** Indícios de razão social: frase com isso é nome de cliente, não do tipo de documento. */
const RAZAO = /\b(LTDA|EIRELI|EPP|ME|MEI|S\/?A|SA|SS|CIA|COMERCIO|SERVICOS LTDA|HOLDING)\b/;

interface Candidata { frase: string; cabecalho: boolean; linhaInteira: boolean }

function candidatas(texto: string): Candidata[] {
  const linhas = normalizar(texto).split("\n").map((l) => l.trim()).filter(Boolean);
  const out: Candidata[] = [];
  linhas.forEach((linha, i) => {
    const partes = [linha, ...linha.split(/:| - | \| /)].map((x) => x.trim().replace(/[.;,:-]+$/, "").trim());
    partes.forEach((p, k) => {
      if (p.length < 5 || p.length > 60 || /\d/.test(p) || RAZAO.test(p)) return;
      const ps = palavras(p).trim().split(" ").filter(Boolean);
      if (!ps.length || ps.length > 8) return;
      if (ps.every((w) => GENERICAS.has(w) || w.length < 3)) return;
      if (ps.length === 1 && (ps[0].length < 6 || k > 0)) return; // palavra solta só se for a linha inteira (título)
      out.push({ frase: ps.join(" "), cabecalho: i < LINHAS_CABECALHO, linhaInteira: k === 0 });
    });
  });
  return out;
}

export interface SugestaoTemplate {
  amostras: number;
  cabecalho: string[];
  todas: string[];
  cnpjs: { cnpj: string; emTodos: boolean }[];
  rotulosCliente: string[];
  rotulosCodigo: { rotulo: string; exemplo: string }[];
  assinatura: string[];
  assinaturaMin: number;
  rotulosData: { rotulo: string; exemplo: string }[];
}

/** Rótulos comuns de código do cliente em contas de consumo e documentos municipais. */
const RE_CODIGO = /\b(UNIDADE CONSUMIDORA|N[OU]? DA INSTALACAO|INSTALACAO|CODIGO DA INSTALACAO|CODIGO DO CLIENTE|COD\.? CLIENTE|N[OU]? DO CLIENTE|NUMERO DO CLIENTE|CONTA CONTRATO|SEU CODIGO|MATRICULA|IDENTIFICADOR|RGI|INSCRICAO MUNICIPAL|INSCRICAO ESTADUAL|INSCRICAO IMOBILIARIA|CADASTRO MUNICIPAL)\b\s*:?\s*([A-Z0-9][A-Z0-9./-]{3,24})/g;

/**
 * Lê os textos de PDFs de exemplo do mesmo tipo e sugere como reconhecê-los:
 * frases fixas presentes em todos (as do começo viram regra de cabeçalho), CNPJs que se repetem
 * (prováveis emissores) e rótulos que antecedem o CNPJ/CPF ou o código do cliente.
 * `excluir`: nomes de clientes que aparecem nas amostras (não podem virar termo do template).
 */
export function aprenderComTextos(textos: string[], excluir: string[] = []): SugestaoTemplate {
  const fora = excluir.map((n) => palavras(n).trim()).filter((n) => n.length >= 4);
  const ehNome = (f: string) => fora.some((n) => n.includes(f) || f.includes(n));
  const porAmostra = textos.map((tx) => {
    const m = new Map<string, Candidata>();
    for (const c of candidatas(tx)) {
      const ant = m.get(c.frase);
      m.set(c.frase, ant ? { ...c, cabecalho: ant.cabecalho || c.cabecalho, linhaInteira: ant.linhaInteira || c.linhaInteira } : c);
    }
    return m;
  });
  const [primeira, ...resto] = porAmostra;
  const comuns = primeira
    ? [...primeira.values()]
        .filter((c) => !ehNome(c.frase) && resto.every((m) => m.has(c.frase)))
        .map((c) => ({ ...c, cabecalho: c.cabecalho && resto.every((m) => m.get(c.frase)!.cabecalho) }))
    : [];
  const nota = (c: Candidata) => (c.cabecalho ? 4 : 0) + Math.min(c.frase.split(" ").length, 5) + (c.linhaInteira ? 1 : 0);
  const ordenadas = comuns.sort((a, b) => nota(b) - nota(a) || b.frase.length - a.frase.length);
  const escolher = (lista: Candidata[], n: number, ja: string[]) => {
    const out: string[] = [];
    for (const c of lista) {
      if (out.length >= n) break;
      if ([...ja, ...out].some((x) => x.includes(c.frase) || c.frase.includes(x))) continue;
      out.push(c.frase);
    }
    return out;
  };
  const cabecalho = escolher(ordenadas.filter((c) => c.cabecalho), 2, []);
  const todas = escolher(ordenadas.filter((c) => !c.cabecalho), 3, cabecalho);

  // assinatura: todas as frases fixas comuns (até 60), sem as já usadas como termo
  const assinatura = ordenadas.map((c) => c.frase).filter((f, i, a) => a.indexOf(f) === i).slice(0, 60);

  // rótulos de data presentes em todos os exemplos (candidatos a competência e vencimento)
  const datasPorAmostra = textos.map((tx) => {
    const m = new Map<string, string>();
    for (const linha of normalizar(tx).split("\n")) {
      for (const d of linha.matchAll(/\b(\d{2}\/\d{2}\/\d{4}|\d{2}\/\d{4}|(?:JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*\/\d{4})\b/g)) {
        const antes = linha.slice(0, d.index).replace(/[^A-Z ]+/g, " ").trim().split(/\s+/).slice(-4).join(" ");
        if (antes.length >= 3 && !m.has(antes)) m.set(antes, d[1]);
      }
    }
    return m;
  });
  const rotulosData = [...(datasPorAmostra[0]?.entries() ?? [])].filter(([r]) => datasPorAmostra.every((m) => m.has(r))).map(([rotulo, exemplo]) => ({ rotulo, exemplo })).slice(0, 8);

  const cnpjsPorAmostra = textos.map(lerCnpjs);
  const cnpjs = [...new Set(cnpjsPorAmostra.flat())].map((cnpj) => ({ cnpj, emTodos: textos.length > 1 && cnpjsPorAmostra.every((l) => l.includes(cnpj)) }));

  const rotulosCliente = new Map<string, number>();
  const rotulosCodigo = new Map<string, string>();
  for (const tx of textos) {
    for (const linha of normalizar(tx).split("\n")) {
      for (const m of linha.matchAll(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g)) {
        const antes = linha.slice(0, m.index).replace(/[^A-Z/ ]+/g, " ").trim().split(/\s+/).slice(-5).join(" ").replace(/^[/ ]+|[/ ]+$/g, "");
        if (antes.length >= 3) rotulosCliente.set(antes, (rotulosCliente.get(antes) ?? 0) + 1);
      }
    }
    for (const m of umaLinha(tx).matchAll(RE_CODIGO)) if (!rotulosCodigo.has(m[1])) rotulosCodigo.set(m[1], m[2]);
  }
  return {
    amostras: textos.length,
    cabecalho,
    todas,
    cnpjs,
    rotulosCliente: [...rotulosCliente.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r).slice(0, 6),
    rotulosCodigo: [...rotulosCodigo.entries()].map(([rotulo, exemplo]) => ({ rotulo, exemplo })).slice(0, 6),
    assinatura: assinatura.length >= 5 ? assinatura : [],
    assinaturaMin: textos.length >= 2 ? ASSINATURA_MIN_PADRAO : 70,
    rotulosData,
  };
}

// ---------------- competência, CPF e caminho da cópia local ----------------

const pad = (n: number) => String(n).padStart(2, "0");

/** Competência de documentos com período ("Período: 01/04/2019 - 30/06/2019" → 2019-06-01) ou "Competência: 05/2026". */
export function lerPeriodo(texto: string): string | null {
  const t = umaLinha(texto);
  const p = /PERIODO\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s*(?:-|A|ATE)\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(t);
  if (p) {
    const mes = Number(p[5]), ano = Number(p[6]);
    if (mes >= 1 && mes <= 12) return `${ano}-${pad(mes)}-01`;
  }
  const c = /(?:COMPETENCIA|MES\/ANO|REFERENCIA|PERIODO)\s*:?\s*(\d{2})\/(\d{4})\b/.exec(t);
  if (c) {
    const mes = Number(c[1]);
    if (mes >= 1 && mes <= 12) return `${c[2]}-${pad(mes)}-01`;
  }
  return null;
}

/** CPFs válidos (só dígitos) na ordem em que aparecem. */
export function lerCpfs(texto: string): string[] {
  const out: string[] = [];
  for (const m of texto.matchAll(/\b(\d{3})\.(\d{3})\.(\d{3})-(\d{2})\b/g)) {
    const d = m.slice(1).join("");
    if (cpfValido(d) && !out.includes(d)) out.push(d);
  }
  return out;
}

function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export const CAMINHO_PADRAO = "[Empresa]/[DocDpto]/[DocTipo]/[DocCompAno]/[DocCompMes]/[DocNome]";

export interface VarsCaminho {
  empresa: string;
  departamento: string;
  tipo: string; // mini-nome
  competencia: string | null; // AAAA-MM-01
  nome: string; // nome do arquivo
  cnpj?: string;
}

/** Tira o que o Windows não aceita em nome de pasta/arquivo. */
export function nomeSeguro(s: string): string {
  return s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80) || "_";
}

/** Caminho relativo da cópia local, com as variáveis do padrão substituídas e cada parte limpa. */
export function montarCaminho(padrao: string | null | undefined, v: VarsCaminho): string {
  const [ano, mes] = v.competencia ? v.competencia.split("-") : ["SemCompetencia", ""];
  const vals: Record<string, string> = {
    EMPRESA: v.empresa,
    CNPJ: v.cnpj ?? "",
    DOCDPTO: v.departamento,
    DOCTIPO: v.tipo,
    DOCCOMPANO: ano,
    DOCCOMPMES: mes || "",
    DOCNOME: v.nome,
  };
  const p = (padrao && padrao.trim()) || CAMINHO_PADRAO;
  const partes = p
    .replace(/\\/g, "/")
    .split("/")
    .map((parte) => parte.replace(/\[([A-Za-z]+)\]/g, (_, k: string) => vals[k.toUpperCase()] ?? ""))
    .map((parte, i, todas) => (i === todas.length - 1 && /\[DocNome\]/i.test(p.split(/[\\/]/).pop() ?? "") ? nomeArquivo(parte) : nomeSeguro(parte)))
    .filter((parte) => parte && parte !== "_" && parte !== "." && parte !== "..");
  if (!/\[DocNome\]/i.test(p)) partes.push(nomeArquivo(v.nome));
  return partes.join("/");
}

function nomeArquivo(s: string): string {
  const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(s.trim())!;
  return nomeSeguro(m[1]) + (m[2] ?? "");
}

/**
 * Competência e vencimento do documento. Com rótulo definido no template, lê só depois dele e,
 * se não achar, devolve um problema (o robô manda conferir em vez de adivinhar).
 * Sem rótulo: guias usam o leitor de guias; relatórios usam o período do cabeçalho (sem vencimento).
 */
export function datasDoDocumento(texto: string, tpl: { categoria: string; regras: RegrasTemplate }): { competencia: string | null; vencimento: string | null; problemas: string[] } {
  const g = lerDadosGuia(texto);
  const ehGuia = tpl.categoria === "GUIA";
  let competencia = ehGuia ? (g.competencia ?? lerPeriodo(texto)) : (lerPeriodo(texto) ?? g.competencia);
  let vencimento = ehGuia ? g.vencimento : null;
  const problemas: string[] = [];
  const r = tpl.regras;
  if (r.rotuloCompetencia) {
    competencia = lerDataDepoisDoRotulo(texto, r.rotuloCompetencia, "competencia");
    if (!competencia) problemas.push(`competência não encontrada depois de "${r.rotuloCompetencia}"`);
  }
  if (r.rotuloVencimento) {
    vencimento = lerDataDepoisDoRotulo(texto, r.rotuloVencimento, "vencimento");
    if (!vencimento) problemas.push(`vencimento não encontrado depois de "${r.rotuloVencimento}"`);
  }
  return { competencia, vencimento, problemas };
}
