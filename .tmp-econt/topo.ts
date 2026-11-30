// e-Contínuo: reconhecimento do tipo de documento por template, aprendizado a partir de PDFs de exemplo
// e montagem do caminho da cópia local. Puro (testado em robo-templates.test.ts).

export interface RegrasTemplate {
  todas: string[]; // todos estes termos precisam aparecer
  alguma: string[]; // pelo menos um destes (se a lista não estiver vazia)
  nenhuma: string[]; // nenhum destes pode aparecer
  cabecalho: string[]; // todos precisam aparecer no início da 1ª página (layout)
  cnpjEmissor: string[]; // CNPJ de quem emite o documento (concessionária, prefeitura, sistema): reforça o reconhecimento e nunca é o cliente
  minimo: number; // pontos mínimos para aceitar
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
export const PONTOS = { todas: 2, cabecalho: 3, alguma: 1, cnpjEmissor: 5 } as const;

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
  const temTermos = r.todas.length + r.alguma.length + r.cabecalho.length > 0;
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

/** Escolhe o template: maior prioridade, depois mais pontos, depois o de menor id. */
export function identificarTemplate<T extends TemplateRobo>(texto: string, templates: T[]): T | null {
  const [melhor] = avaliarTemplates(texto, templates);
  return melhor?.ok ? melhor.t : null;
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
  };
}
