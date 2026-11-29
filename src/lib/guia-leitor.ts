// Identifica os dados de uma guia a partir do texto extraído do PDF. Puro (testado em guia-leitor.test.ts).

export interface DadosGuia {
  tipo: string | null;
  cnpjs: string[]; // só dígitos, na ordem em que aparecem
  valorCentavos: number | null;
  vencimento: string | null; // AAAA-MM-DD
  competencia: string | null; // AAAA-MM-01
  codigoBarras: string | null; // só dígitos (47 boleto, 48 arrecadação)
}

const TIPOS: [string, RegExp][] = [
  ["DAS", /Documento\s+de\s+Arrecada[cç][aã]o\s+do\s+Simples|\bDAS(?:\s*-?\s*MEI)?\b|PGDAS/i],
  ["DAE", /Documento\s+de\s+Arrecada[cç][aã]o\s+do\s+eSocial|\bDAE\b/i],
  ["FGTS", /\bFGTS\b|\bGFD\b|\bGRF\b|Guia\s+do\s+FGTS/i],
  ["GPS", /Guia\s+da\s+Previd[eê]ncia\s+Social|\bGPS\b/i],
  ["DARF", /Documento\s+de\s+Arrecada[cç][aã]o\s+de\s+Receitas\s+Federais|\bDARF\b/i],
  ["ICMS", /\bGARE\b|\bDARE\b|\bICMS\b|\bGNRE\b/i],
  ["ISS", /\bISSQN?\b|Imposto\s+Sobre\s+Servi[cç]os/i],
];

/** Palavras que aparecem no nome/mininome da obrigação para cada tipo de guia. */
export const PALAVRAS_TIPO: Record<string, string[]> = {
  DAS: ["DAS", "SIMPLES", "PGDAS", "MEI"],
  DAE: ["DAE", "ESOCIAL", "DOMÉSTIC", "DOMESTIC"],
  FGTS: ["FGTS", "GFD", "GRF", "SEFIP"],
  GPS: ["GPS", "INSS", "PREVID"],
  DARF: ["DARF", "DCTF", "IRPJ", "CSLL", "PIS", "COFINS", "IRRF", "IRPF", "INSS", "REINF"],
  ICMS: ["ICMS", "GARE", "DARE", "GNRE", "SPED ICMS", "ST"],
  ISS: ["ISS", "ISSQN"],
};

const MESES: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const pad = (n: number) => String(n).padStart(2, "0");

function cnpjValido(d: string): boolean {
  if (!/^\d{14}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((a, p, i) => a + Number(d[i]) * p, 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

const dataIso = (d: string, m: string, a: string) => {
  const ano = a.length === 2 ? 2000 + Number(a) : Number(a);
  const mes = Number(m), dia = Number(d);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || ano < 2000 || ano > 2100) return null;
  return `${ano}-${pad(mes)}-${pad(dia)}`;
};

const RE_DATA = /\b(\d{2})\/(\d{2})\/(\d{4})\b/g;
const RE_VALOR = /(?:R\$\s*)?\b(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\b/g;

/** Procura o primeiro casamento de `re` até `alcance` caracteres depois de algum dos rótulos. */
function depoisDoRotulo<T>(texto: string, rotulos: RegExp, re: RegExp, conv: (m: RegExpExecArray) => T | null, alcance = 90): T | null {
  const r = new RegExp(rotulos.source, rotulos.flags.includes("g") ? rotulos.flags : rotulos.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = r.exec(texto))) {
    const trecho = texto.slice(m.index + m[0].length, m.index + m[0].length + alcance);
    const rr = new RegExp(re.source, re.flags.replace("g", ""));
    const v = rr.exec(trecho);
    if (v) {
      const c = conv(v);
      if (c !== null) return c;
    }
  }
  return null;
}

const centavos = (m: RegExpExecArray) => Number(m[1].replace(/\./g, "")) * 100 + Number(m[2]);

export function lerDadosGuia(texto: string): DadosGuia {
  const t = texto.replace(/\r/g, "");

  const tipo = TIPOS.find(([, re]) => re.test(t))?.[0] ?? null;

  const cnpjs: string[] = [];
  for (const m of t.matchAll(/\b(\d{2})\.?(\d{3})\.?(\d{3})\/?(\d{4})-?(\d{2})\b/g)) {
    const d = m.slice(1).join("");
    if (cnpjValido(d) && !cnpjs.includes(d)) cnpjs.push(d);
  }

  const valorCentavos =
    depoisDoRotulo(t, /Valor\s+Total\s+do\s+Documento|Valor\s+Total|Total\s+a\s+(?:Recolher|Pagar)|Valor\s+a\s+(?:Pagar|Recolher)|Valor\s+do\s+Documento|Valor\s+Cobrado|TOTAL/i, RE_VALOR, centavos, 60) ??
    (() => {
      let max: number | null = null;
      for (const m of t.matchAll(RE_VALOR)) { const v = centavos(m); if (max === null || v > max) max = v; }
      return max;
    })();

  const conv = (m: RegExpExecArray) => dataIso(m[1], m[2], m[3]);
  let vencimento = depoisDoRotulo(t, /Pagar\s+(?:este\s+documento\s+)?at[eé]|Data\s+(?:de\s+)?Vencimento|Vencimento|Data\s+Limite|Pag[aá]vel\s+at[eé]|Vencto\.?/i, RE_DATA, conv);
  if (!vencimento) {
    // sem rótulo: a maior data do documento (emissão e apuração costumam ser anteriores)
    const datas = [...t.matchAll(RE_DATA)].map(conv).filter((x): x is string => Boolean(x)).sort();
    vencimento = datas.at(-1) ?? null;
  }

  const rotComp = /Per[ií]odo\s+de\s+Apura[cç][aã]o|Compet[eê]ncia|M[eê]s\s*\/\s*Ano|Refer[eê]ncia|PA\s*:/i;
  const competencia =
    depoisDoRotulo(t, rotComp, /\b(\d{2})\/(\d{2})\/(\d{4})\b|\b(\d{2})\/(\d{4})\b|\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?\s*(?:\/|de)?\s*(\d{4})\b/i, (m) => {
      if (m[1]) return dataIso("01", m[2], m[3]);
      if (m[4]) return dataIso("01", m[4], m[5]);
      const mes = MESES[m[6].toLowerCase().slice(0, 3)];
      return mes ? `${m[7]}-${pad(mes)}-01` : null;
    }) ?? null;

  const linha = t.match(/\b(\d{11})-?(\d)\s+(\d{11})-?(\d)\s+(\d{11})-?(\d)\s+(\d{11})-?(\d)\b/) ?? t.match(/\b(\d{5})\.(\d{5})\s+(\d{5})\.(\d{6})\s+(\d{5})\.(\d{6})\s+(\d)\s+(\d{14})\b/);
  const codigoBarras = linha ? linha.slice(1).join("") : null;

  return { tipo, cnpjs, valorCentavos, vencimento, competencia, codigoBarras };
}

/** Pontua o quanto uma demanda em aberto combina com a guia lida. */
export function pontuarDemanda(g: DadosGuia, d: { competencia: string; prazoLegal: string; obrigacao: string; mininome?: string | null }): number {
  let p = 0;
  if (g.competencia && d.competencia === g.competencia) p += 3;
  if (g.vencimento) {
    const dif = Math.abs(Date.parse(d.prazoLegal) - Date.parse(g.vencimento)) / 86_400_000;
    if (dif === 0) p += 3;
    else if (dif <= 5) p += 1;
  }
  if (g.tipo) {
    const nome = `${d.obrigacao} ${d.mininome ?? ""}`.toUpperCase();
    if ((PALAVRAS_TIPO[g.tipo] ?? []).some((w) => nome.includes(w))) p += 2;
  }
  return p;
}

/** Escolhe a demanda só se a melhor for clara (pontuação ≥ 4 e sem empate). */
export function escolherDemanda<T extends { id: number; pontos: number }>(cands: T[]): T | null {
  const ord = [...cands].sort((a, b) => b.pontos - a.pontos);
  if (!ord.length || ord[0].pontos < 4) return null;
  if (ord[1] && ord[1].pontos === ord[0].pontos) return null;
  return ord[0];
}
