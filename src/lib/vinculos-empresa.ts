/**
 * Exclusão segura de empresa: só pode excluir quem não tem movimento em nenhum módulo.
 * O cadastro dela (contatos, tags, obrigações marcadas, responsáveis, códigos do e-Contínuo e o
 * histórico do cadastro) vai junto; qualquer item abaixo bloqueia a exclusão.
 */
import { descreverContagens } from "./exclusao";

export const VINCULOS_EMPRESA = {
  demandas: ["demanda", "demandas"],
  processos: ["processo", "processos"],
  recorrentes: ["processo recorrente", "processos recorrentes"],
  solicitacoes: ["solicitação", "solicitações"],
  arquivos: ["arquivo", "arquivos"],
  docCobrancas: ["cobrança de documentos (AC Docs)", "cobranças de documentos (AC Docs)"],
  docLinks: ["link de documentos (AC Docs)", "links de documentos (AC Docs)"],
  docMatrizes: ["matriz de documentos (AC Docs)", "matrizes de documentos (AC Docs)"],
  comunicados: ["comunicado", "comunicados"],
  calendario: ["evento do calendário", "eventos do calendário"],
  certificados: ["certificado digital", "certificados digitais"],
  leituras: ["guia lida no Leitor", "guias lidas no Leitor"],
  roboDocumentos: ["documento do e-Contínuo", "documentos do e-Contínuo"],
  nps: ["resposta de NPS", "respostas de NPS"],
  whatsapp: ["envio de WhatsApp", "envios de WhatsApp"],
} as const;

export type ChaveVinculo = keyof typeof VINCULOS_EMPRESA;
export type VinculosEmpresa = Partial<Record<ChaveVinculo, number>>;

/** Lista legível dos vínculos encontrados, ex.: ["3 demandas", "1 processo"]. Vazia = pode excluir. */
export function descreverVinculos(v: VinculosEmpresa): string[] {
  return descreverContagens(VINCULOS_EMPRESA, v);
}

export function podeExcluirEmpresa(v: VinculosEmpresa): boolean {
  return descreverVinculos(v).length === 0;
}
