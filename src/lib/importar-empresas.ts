/**
 * Importação de empresas por planilha: lógica pura (cabeçalho, conversão e validação de cada linha).
 * O acesso ao banco fica em app/(app)/empresas/importar/actions.ts.
 */
import { limparDocumento } from "./formato";

/** Cabeçalho da planilha modelo (mesma ordem da exportação do Acessórias). */
export const COLUNAS_MODELO = [
  "Razão social", "ID", "CNPJ", "Fone", "Regime", "Nome fantasia", "NIRE", "Insc. Municipal", "Dt.Insc. Municipal",
  "Endereço", "Número", "Complemento", "CEP", "Bairro", "Cidade", "UF", "Data de abertura", "Cli. desde", "Cli. até",
  "Ativa?", "Honorários", "Website da empresa", "Apelido e-contínuo", "Grupo de Empresas", "Nome do Contato",
  "Cargo do Contato", "Telefone do Contato", "Email do Contato", "Departamentos do Contato", "Inscrições Estaduais",
  "Empresa Isenta", "Outros identificadores", "Comentários e anotações gerais", "Tags",
] as const;

/** "Dt.Insc. Municipal" → "dt_insc_municipal"; "Gente & Cultura" → "gente_cultura". */
export function normalizarCabecalho(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// nomes aceitos para cada campo (já normalizados); os da planilha antiga continuam valendo
const ALIASES = {
  razao: ["razao_social", "razao"],
  codigo: ["id", "codigo", "codigo_interno", "cod"],
  cnpj: ["cnpj", "cnpj_cpf", "cpf", "documento"],
  fone: ["fone", "telefone", "telefones"],
  regime: ["regime", "regime_tributario"],
  fantasia: ["nome_fantasia", "fantasia"],
  nire: ["nire"],
  im: ["insc_municipal", "inscricao_municipal", "im"],
  dataIm: ["dt_insc_municipal", "data_insc_municipal", "data_inscricao_municipal"],
  endereco: ["endereco", "logradouro"],
  numero: ["numero", "n"],
  complemento: ["complemento"],
  cep: ["cep"],
  bairro: ["bairro"],
  cidade: ["cidade", "municipio"],
  uf: ["uf", "estado"],
  ibge: ["ibge", "codigo_ibge", "municipio_ibge"],
  dataAbertura: ["data_de_abertura", "data_abertura", "abertura"],
  clienteDesde: ["cli_desde", "cliente_desde"],
  clienteAte: ["cli_ate", "cliente_ate"],
  ativa: ["ativa", "ativo"],
  honorarios: ["honorarios", "honorario"],
  website: ["website_da_empresa", "website", "site"],
  apelido: ["apelido_e_continuo", "apelido"],
  grupo: ["grupo_de_empresas", "grupo"],
  contatoNome: ["nome_do_contato", "contato"],
  contatoCargo: ["cargo_do_contato"],
  contatoTelefone: ["telefone_do_contato"],
  contatoEmail: ["email_do_contato", "e_mail_do_contato"],
  contatoDeptos: ["departamentos_do_contato"],
  ie: ["inscricoes_estaduais", "inscricao_estadual", "ie"],
  ieIsenta: ["empresa_isenta", "ie_isenta", "isenta"],
  outrosIds: ["outros_identificadores"],
  observacoes: ["comentarios_e_anotacoes_gerais", "observacoes", "comentarios"],
  tags: ["tags"],
} as const;

export type Campo = keyof typeof ALIASES;

/** Colunas da exportação do Acessórias que não têm campo no GuiaPro: ignoradas sem aviso. */
const IGNORADAS = new Set(["cadastro", "data_de_cadastro", "data_cadastro"]);

export interface Cabecalho {
  ix: Record<Campo, number>;
  /**
   * colunas que não são campos do cadastro: podem ser departamentos (responsável pela empresa).
   * depoisDeTags = está à direita da coluna Tags, onde o modelo põe os departamentos.
   */
  extras: { i: number; nome: string; depoisDeTags: boolean }[];
}

export function mapearCabecalho(cab: string[]): Cabecalho {
  const norm = cab.map(normalizarCabecalho);
  const usadas = new Set<number>();
  const ix = {} as Record<Campo, number>;
  for (const campo of Object.keys(ALIASES) as Campo[]) {
    const i = norm.findIndex((c, k) => !usadas.has(k) && (ALIASES[campo] as readonly string[]).includes(c));
    ix[campo] = i;
    if (i >= 0) usadas.add(i);
  }
  const extras = cab
    .map((nome, i) => ({ i, nome: nome.trim(), depoisDeTags: ix.tags >= 0 && i > ix.tags }))
    .filter((c) => !usadas.has(c.i) && c.nome !== "" && !IGNORADAS.has(norm[c.i]));
  return { ix, extras };
}

/**
 * Acha um cadastro pelo nome: igual (sem acento/maiúscula) ou, se não houver, o nome cadastrado mais longo que é o
 * começo do texto. Ex.: "Lucro Presumido - S Inscrição Estadual - MATRIZ" → "Lucro Presumido" (nome composto do
 * Acessórias). Nomes repetidos no cadastro = ambíguo (null). Não achou = undefined.
 */
export function acharPorNome<T extends { id: number; nome: string }>(texto: string, lista: T[]): T | null | undefined {
  const alvo = normalizarCabecalho(texto);
  if (!alvo) return undefined;
  const iguais = lista.filter((x) => normalizarCabecalho(x.nome) === alvo);
  if (iguais.length) return iguais.length === 1 ? iguais[0] : null;
  const prefixos = lista
    .map((x) => ({ x, n: normalizarCabecalho(x.nome) }))
    .filter(({ n }) => n && alvo.startsWith(n + "_"))
    .sort((a, b) => b.n.length - a.n.length);
  if (!prefixos.length) return undefined;
  if (prefixos.length > 1 && prefixos[1].n.length === prefixos[0].n.length) return null;
  return prefixos[0].x;
}

/** Junta avisos iguais de várias linhas: "regime X não encontrado (linhas 2, 3, 7 e mais 40)". */
export function agruparAvisos(avisos: { linha: number | null; texto: string }[], maxLinhas = 10): string[] {
  const grupos = new Map<string, number[]>();
  for (const a of avisos) {
    const g = grupos.get(a.texto) ?? [];
    if (a.linha != null) g.push(a.linha);
    grupos.set(a.texto, g);
  }
  return [...grupos].map(([texto, linhas]) => {
    if (!linhas.length) return texto;
    const mostra = linhas.slice(0, maxLinhas).join(", ");
    const resto = linhas.length - maxLinhas;
    return `${texto} (linha${linhas.length > 1 ? "s" : ""} ${mostra}${resto > 0 ? ` e mais ${resto}` : ""})`;
  });
}

/** "31/12/2024", "1/2/24", "2024-12-31" → "2024-12-31"; vazio → null; inválida → false. */
export function lerData(txt: string): string | null | false {
  const s = txt.trim();
  if (!s) return null;
  let a: number, m: number, d: number;
  let r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/);
  if (r) [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else {
    r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/);
    if (!r) return false;
    [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])];
    if (r[3].length === 2) a += a <= 50 ? 2000 : 1900;
  }
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (a < 1900 || dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return false;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Sim/Não: "Sim", "S", "X", "1", "Ativa"... → true; "Não", "N", "0", "Inativa"... → false; vazio → null; outro → undefined. */
export function lerSimNao(txt: string): boolean | null | undefined {
  const s = normalizarCabecalho(txt);
  if (!s) return null;
  if (["sim", "s", "x", "1", "true", "verdadeiro", "yes", "y", "ativa", "ativo", "isenta", "isento"].includes(s)) return true;
  if (["nao", "n", "0", "false", "falso", "no", "inativa", "inativo"].includes(s)) return false;
  return undefined;
}

/** "R$ 1.234,56" / "1234,56" / "1234.56" / "1.234" → centavos; vazio → null; inválido → undefined. */
export function lerValorCentavos(txt: string): number | null | undefined {
  let s = txt.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return undefined;
  return Math.round(Number(s) * 100);
}

/** Lista dentro de uma célula: "Fiscal, Contábil; DP" → ["Fiscal", "Contábil", "DP"]. */
export function lerLista(txt: string): string[] {
  return [...new Set(txt.split(/[,;|\n]/).map((x) => x.trim()).filter(Boolean))];
}

export interface ContatoLido {
  nome: string;
  cargo: string | null;
  telefone: string | null;
  email: string | null;
  departamentos: string[];
}

export interface EmpresaLida {
  cnpjCpf: string;
  razaoSocial: string;
  nomeFantasia: string;
  codigoInterno: number | null;
  telefones: string | null;
  regime: string | null;
  nire: string | null;
  inscricaoMunicipal: string | null;
  dataInscricaoMunicipal: string | null;
  endereco: string | null;
  numero: string | null;
  complemento: string | null;
  cep: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  municipioIbge: string | null;
  dataAbertura: string | null;
  clienteDesde: string | null;
  clienteAte: string | null;
  ativa: boolean;
  motivoInativacao: string | null;
  honorarioCentavos: number | null;
  website: string | null;
  apelido: string | null;
  grupo: string;
  inscricaoEstadual: string | null;
  ieIsenta: boolean;
  ceiCno: string | null;
  observacoes: string | null;
  tags: string[];
  contato: ContatoLido | null;
}

export type ResultadoLinha = { ok: true; empresa: EmpresaLida; avisos: string[] } | { ok: false; erro: string };

export const MOTIVO_INATIVA_IMPORTACAO = "Inativa na planilha de importação";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Converte uma linha da planilha. Avisos não impedem a importação; erro impede. */
export function lerLinhaEmpresa(l: string[], ix: Record<Campo, number>): ResultadoLinha {
  const avisos: string[] = [];
  const v = (c: Campo) => (ix[c] >= 0 ? (l[ix[c]] ?? "").trim() : "");
  /** texto opcional com limite: maior que o limite é cortado, com aviso */
  const txt = (c: Campo, max: number, rotulo: string): string | null => {
    const x = v(c).replace(/\s+/g, " ");
    if (!x) return null;
    if (x.length > max) avisos.push(`${rotulo} com mais de ${max} caracteres: cortado`);
    return x.slice(0, max);
  };
  const data = (c: Campo, rotulo: string): string | null => {
    const x = lerData(v(c));
    if (x === false) {
      avisos.push(`${rotulo} "${v(c)}" inválida: não importada`);
      return null;
    }
    return x;
  };

  const doc = limparDocumento(v("cnpj"));
  if (doc.length !== 14 && doc.length !== 11) return { ok: false, erro: v("cnpj") ? `documento "${v("cnpj")}" inválido` : "sem CNPJ/CPF" };
  const razao = v("razao").replace(/\s+/g, " ");
  if (razao.length < 2) return { ok: false, erro: "razão social vazia" };
  if (razao.length > 200) avisos.push("Razão social com mais de 200 caracteres: cortada");

  const codigoTxt = v("codigo");
  let codigoInterno: number | null = null;
  if (codigoTxt) {
    if (/^\d{1,9}$/.test(codigoTxt) && Number(codigoTxt) > 0) codigoInterno = Number(codigoTxt);
    else avisos.push(`ID "${codigoTxt}" não é um número: importada sem código`);
  }

  const cepTxt = v("cep").replace(/\D/g, "");
  if (cepTxt && cepTxt.length !== 8) avisos.push(`CEP "${v("cep")}" inválido: não importado`);
  const uf = v("uf").toUpperCase();
  if (uf && !/^[A-Z]{2}$/.test(uf)) avisos.push(`UF "${v("uf")}" inválida: não importada`);
  const ibge = v("ibge").replace(/\D/g, "");

  const ativaLida = lerSimNao(v("ativa"));
  if (ativaLida === undefined) avisos.push(`"Ativa?" com valor "${v("ativa")}" não reconhecido: importada como ativa`);
  const ativa = ativaLida !== false;

  const isentaLida = lerSimNao(v("ieIsenta"));
  if (isentaLida === undefined) avisos.push(`"Empresa Isenta" com valor "${v("ieIsenta")}" não reconhecido: considerada não isenta`);
  const ieIsenta = isentaLida === true;

  const honorario = lerValorCentavos(v("honorarios"));
  if (honorario === undefined) avisos.push(`Honorários "${v("honorarios")}" inválido: não importado`);

  // textos que não cabem no campo vão para as observações, para não perder nada
  const extrasObs: string[] = [];
  const ieTxt = v("ie").replace(/\s+/g, " ");
  let inscricaoEstadual: string | null = null;
  if (ieTxt && !ieIsenta) {
    if (ieTxt.length <= 40) inscricaoEstadual = ieTxt;
    else {
      extrasObs.push(`Inscrições estaduais: ${ieTxt}`);
      avisos.push("Inscrições estaduais com mais de 40 caracteres: foram para as observações");
    }
  }
  const outros = v("outrosIds").replace(/\s+/g, " ");
  let ceiCno: string | null = null;
  if (outros) {
    if (outros.length <= 20) ceiCno = outros;
    else {
      extrasObs.push(`Outros identificadores: ${outros}`);
      avisos.push("Outros identificadores com mais de 20 caracteres: foram para as observações (não cabem em CEI/CNO)");
    }
  }
  const obs = [v("observacoes"), ...extrasObs].filter(Boolean).join("\n\n");
  if (obs.length > 5000) avisos.push("Comentários com mais de 5000 caracteres: cortados");

  const tags = lerLista(v("tags")).map((x) => x.slice(0, 60));

  // contato (um por linha; outra linha com o mesmo CNPJ acrescenta mais um contato)
  let contato: ContatoLido | null = null;
  const cNome = v("contatoNome").replace(/\s+/g, " ");
  const cEmailTxt = v("contatoEmail").toLowerCase();
  const cTel = v("contatoTelefone").replace(/\s+/g, " ");
  const cCargo = v("contatoCargo").replace(/\s+/g, " ");
  if (cNome || cEmailTxt || cTel) {
    let email: string | null = null;
    if (cEmailTxt) {
      if (EMAIL.test(cEmailTxt) && cEmailTxt.length <= 190) email = cEmailTxt;
      else avisos.push(`E-mail do contato "${cEmailTxt}" inválido: contato importado sem e-mail`);
    }
    if (cTel.length > 20) avisos.push("Telefone do contato com mais de 20 caracteres: cortado");
    const nome = (cNome || email || cTel).slice(0, 120);
    if (nome.length >= 2) {
      contato = { nome, cargo: cCargo ? cCargo.slice(0, 80) : null, telefone: cTel ? cTel.slice(0, 20) : null, email, departamentos: lerLista(v("contatoDeptos")) };
    } else avisos.push("Contato sem nome, e-mail ou telefone válido: não importado");
  }

  const empresa: EmpresaLida = {
    cnpjCpf: doc,
    razaoSocial: razao.slice(0, 200),
    nomeFantasia: (txt("fantasia", 200, "Nome fantasia") ?? razao).slice(0, 200),
    codigoInterno,
    telefones: txt("fone", 100, "Fone"),
    regime: v("regime") || null,
    nire: txt("nire", 20, "NIRE"),
    inscricaoMunicipal: txt("im", 40, "Inscrição municipal"),
    dataInscricaoMunicipal: data("dataIm", "Data da inscrição municipal"),
    endereco: txt("endereco", 200, "Endereço"),
    numero: txt("numero", 20, "Número"),
    complemento: txt("complemento", 100, "Complemento"),
    cep: cepTxt.length === 8 ? cepTxt : null,
    bairro: txt("bairro", 100, "Bairro"),
    cidade: txt("cidade", 100, "Cidade"),
    uf: /^[A-Z]{2}$/.test(uf) ? uf : null,
    municipioIbge: /^\d{7}$/.test(ibge) ? ibge : null,
    dataAbertura: data("dataAbertura", "Data de abertura"),
    clienteDesde: data("clienteDesde", "Cliente desde"),
    clienteAte: data("clienteAte", "Cliente até"),
    ativa,
    motivoInativacao: ativa ? null : MOTIVO_INATIVA_IMPORTACAO,
    honorarioCentavos: honorario ?? null,
    website: txt("website", 190, "Website"),
    apelido: txt("apelido", 100, "Apelido"),
    grupo: txt("grupo", 80, "Grupo") ?? "Geral",
    inscricaoEstadual,
    ieIsenta,
    ceiCno,
    observacoes: obs ? obs.slice(0, 5000) : null,
    tags,
    contato,
  };
  return { ok: true, empresa, avisos };
}
