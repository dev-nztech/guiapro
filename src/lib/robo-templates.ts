// e-Contínuo: reconhecimento do tipo de documento por template e montagem do caminho da cópia local.
// Puro (testado em robo-templates.test.ts).

export interface RegrasTemplate {
  todas: string[]; // todos estes termos precisam aparecer
  alguma: string[]; // pelo menos um destes (se a lista não estiver vazia)
  nenhuma: string[]; // nenhum destes pode aparecer
}

export interface TemplateRobo {
  id: number;
  descricao: string;
  categoria: string;
  prioridade: number;
  regras: RegrasTemplate;
}

/** Maiúsculas, sem acentos, espaços simples: compara texto de PDF/OCR sem se importar com a grafia. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n");
}

/** Texto normalizado numa linha só (termos podem quebrar linha no PDF). */
const umaLinha = (s: string) => normalizar(s).replace(/\s+/g, " ");

export function limparRegras(r: Partial<RegrasTemplate> | null | undefined): RegrasTemplate {
  const lista = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
  return { todas: lista(r?.todas), alguma: lista(r?.alguma), nenhuma: lista(r?.nenhuma) };
}

/** Quantos termos casaram (0 = não casou). */
export function casarRegras(textoLinha: string, r: RegrasTemplate): number {
  if (!r.todas.length && !r.alguma.length) return 0;
  const tem = (termo: string) => textoLinha.includes(umaLinha(termo));
  if (r.nenhuma.some(tem)) return 0;
  if (!r.todas.every(tem)) return 0;
  const algumas = r.alguma.filter(tem).length;
  if (r.alguma.length && !algumas) return 0;
  return r.todas.length * 2 + algumas;
}

/** Escolhe o template: maior prioridade, depois mais termos casados, depois o de menor id. */
export function identificarTemplate<T extends TemplateRobo>(texto: string, templates: T[]): T | null {
  const linha = umaLinha(texto);
  let melhor: { t: T; pontos: number } | null = null;
  for (const t of templates) {
    const pontos = casarRegras(linha, t.regras);
    if (!pontos) continue;
    if (!melhor || t.prioridade > melhor.t.prioridade || (t.prioridade === melhor.t.prioridade && (pontos > melhor.pontos || (pontos === melhor.pontos && t.id < melhor.t.id)))) melhor = { t, pontos };
  }
  return melhor?.t ?? null;
}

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
