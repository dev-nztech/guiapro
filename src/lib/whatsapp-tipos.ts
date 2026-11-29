/**
 * Tipos de envio pelo WhatsApp e as variáveis de cada modelo (template) — puro, usado no servidor e na tela.
 *
 * A Meta só deixa mandar mensagem fora da janela de 24 h com MODELO APROVADO. Cada tipo de envio tem
 * as variáveis numa ordem fixa: no modelo posicional elas são {{1}}, {{2}}…; no nomeado, {{empresa}}, {{obrigacao}}…
 * Valores de variável não podem ter quebra de linha nem mais de 4 espaços seguidos (regra da Meta).
 */
export type TipoWhatsapp = "guia" | "guia_agendada" | "lembrete_vencimento";

export interface VariavelWa { nome: string; rotulo: string; exemplo: string }
export interface DefTipoWa {
  tipo: TipoWhatsapp;
  rotulo: string;
  quando: string;
  /** cabeçalho do modelo: DOCUMENT (a guia em PDF vai anexada) ou nenhum */
  documento: boolean;
  variaveis: VariavelWa[];
  categoria: "UTILITY";
}

const vEmpresa = { nome: "empresa", rotulo: "Empresa", exemplo: "Padaria Pão Quente Ltda" };
const vObrigacao = { nome: "obrigacao", rotulo: "Obrigação", exemplo: "DAS – Simples Nacional" };
const vCompetencia = { nome: "competencia", rotulo: "Competência", exemplo: "10/2026" };
const vVencimento = { nome: "vencimento", rotulo: "Vencimento", exemplo: "20/11/2026" };

export const TIPOS_WHATSAPP: DefTipoWa[] = [
  {
    tipo: "guia",
    rotulo: "Envio da guia (agora)",
    quando: "Ao dar baixa ou reenviar com \"Enviar agora\", no Leitor de guias, no e-Contínuo com envio imediato e no botão \"Enviar pelo WhatsApp\" da demanda.",
    documento: true,
    variaveis: [vEmpresa, vObrigacao, vCompetencia, vVencimento],
    categoria: "UTILITY",
  },
  {
    tipo: "guia_agendada",
    rotulo: "Envio agendado",
    quando: "No horário de envio do departamento (rotina enviar-fila). Uma mensagem por guia, com o PDF.",
    documento: true,
    variaveis: [vEmpresa, vObrigacao, vCompetencia, vVencimento],
    categoria: "UTILITY",
  },
  {
    tipo: "lembrete_vencimento",
    rotulo: "Lembrete de vencimento",
    quando: "N dias antes do vencimento das guias já enviadas (rotina lembrar-vencimentos). Uma mensagem por empresa, sem anexo.",
    documento: false,
    variaveis: [
      vEmpresa,
      { nome: "guias", rotulo: "Guias (lista em uma linha)", exemplo: "DAS 10/2026 vence 20/11; FGTS 10/2026 vence 20/11" },
      { nome: "vencimento", rotulo: "Primeiro vencimento", exemplo: "20/11/2026" },
    ],
    categoria: "UTILITY",
  },
];

export const defTipo = (tipo: string) => TIPOS_WHATSAPP.find((x) => x.tipo === tipo);

/** Valor seguro para variável de modelo: sem quebras de linha/tabs, sem 5+ espaços, até 1024 caracteres. */
export function valorVariavel(v: unknown): string {
  const s = String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();
  return (s || "-").slice(0, 1024);
}

export interface ComponenteMeta { type: string; format?: string; text?: string }
export interface ModeloMeta { name: string; language: string; status: string; category?: string; parameter_format?: string; components: ComponenteMeta[] }

/**
 * Confere o modelo da Meta contra o tipo de envio. Devolve a lista de problemas (vazia = pode usar)
 * e o formato das variáveis detectado.
 */
export function conferirModelo(def: DefTipoWa, m: ModeloMeta | undefined, idioma: string): { problemas: string[]; formato: "posicional" | "nomeado" } {
  if (!m) return { problemas: [`Modelo não encontrado na conta do WhatsApp (idioma ${idioma}).`], formato: "posicional" };
  const problemas: string[] = [];
  if (m.status !== "APPROVED") problemas.push(`Modelo com status ${m.status} na Meta (precisa estar APPROVED).`);
  const cab = m.components.find((c) => c.type === "HEADER");
  if (def.documento && cab?.format !== "DOCUMENT") problemas.push("O cabeçalho do modelo precisa ser do tipo Documento (a guia vai anexada).");
  if (!def.documento && cab && cab.format !== "TEXT") problemas.push("Este envio não tem anexo: use cabeçalho de texto ou nenhum.");
  if (cab?.format === "TEXT" && /\{\{/.test(cab.text ?? "")) problemas.push("O cabeçalho não pode ter variáveis neste envio.");
  const corpo = m.components.find((c) => c.type === "BODY")?.text ?? "";
  const nomeadas = [...corpo.matchAll(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/g)].map((x) => x[1]);
  const numeradas = [...corpo.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((x) => Number(x[1]));
  const formato = m.parameter_format === "NAMED" || (nomeadas.length > 0 && numeradas.length === 0) ? "nomeado" : "posicional";
  const esperado = def.variaveis.map((v) => v.nome);
  if (formato === "nomeado") {
    const sobra = [...new Set(nomeadas)].filter((n) => !esperado.includes(n));
    if (sobra.length) problemas.push(`Variáveis que o sistema não preenche: ${sobra.map((n) => `{{${n}}}`).join(", ")}. Use: ${esperado.map((n) => `{{${n}}}`).join(", ")}.`);
  } else {
    const max = numeradas.length ? Math.max(...numeradas) : 0;
    if (max > esperado.length) problemas.push(`O modelo usa {{${max}}}, mas este envio tem só ${esperado.length} variáveis.`);
    if (max < esperado.length) problemas.push(`O modelo usa ${max} variável(is); este envio manda ${esperado.length} (${esperado.map((n, i) => `{{${i + 1}}} ${n}`).join(", ")}). A Meta recusa quantidade diferente.`);
  }
  return { problemas, formato };
}
