import "server-only";
import type { ChaveVinculo, VinculosEmpresa } from "@/lib/vinculos-empresa";
import { contarPorConsultas, type Executor } from "./exclusao";

// chave do vínculo → consulta que devolve (empresa_id, quantidade)
const CONSULTAS: Record<ChaveVinculo, string> = {
  demandas: "SELECT empresa_id id, COUNT(*) n FROM demandas WHERE empresa_id IN (?) GROUP BY empresa_id",
  processos: "SELECT empresa_id id, COUNT(*) n FROM processos WHERE empresa_id IN (?) GROUP BY empresa_id",
  recorrentes: "SELECT empresa_id id, COUNT(*) n FROM processos_recorrentes WHERE empresa_id IN (?) GROUP BY empresa_id",
  solicitacoes: "SELECT empresa_id id, COUNT(*) n FROM solicitacoes WHERE empresa_id IN (?) GROUP BY empresa_id",
  arquivos: "SELECT empresa_id id, COUNT(*) n FROM empresa_arquivos WHERE empresa_id IN (?) GROUP BY empresa_id",
  docCobrancas: "SELECT empresa_id id, COUNT(*) n FROM doc_cobrancas WHERE empresa_id IN (?) GROUP BY empresa_id",
  docLinks: "SELECT empresa_id id, COUNT(*) n FROM doc_links WHERE empresa_id IN (?) GROUP BY empresa_id",
  docMatrizes: "SELECT empresa_id id, COUNT(*) n FROM doc_matriz_empresas WHERE empresa_id IN (?) GROUP BY empresa_id",
  comunicados: "SELECT empresa_id id, COUNT(*) n FROM comunicado_empresas WHERE empresa_id IN (?) GROUP BY empresa_id",
  calendario: "SELECT empresa_id id, COUNT(*) n FROM calendario_eventos WHERE empresa_id IN (?) GROUP BY empresa_id",
  certificados: "SELECT empresa_id id, COUNT(*) n FROM certificados WHERE empresa_id IN (?) GROUP BY empresa_id",
  leituras: "SELECT empresa_id id, COUNT(*) n FROM leituras_guia WHERE empresa_id IN (?) GROUP BY empresa_id",
  roboDocumentos: "SELECT empresa_id id, COUNT(*) n FROM robo_documentos WHERE empresa_id IN (?) GROUP BY empresa_id",
  nps: "SELECT empresa_id id, COUNT(*) n FROM nps_respostas WHERE empresa_id IN (?) GROUP BY empresa_id",
  whatsapp: "SELECT c.empresa_id id, COUNT(*) n FROM whatsapp_envios w JOIN contatos c ON c.id = w.contato_id WHERE c.empresa_id IN (?) GROUP BY c.empresa_id",
};

/** Conta o movimento de cada empresa em todos os módulos (para a exclusão segura). */
export function contarVinculosEmpresas(ids: number[], executor?: Executor): Promise<Map<number, VinculosEmpresa>> {
  return contarPorConsultas(CONSULTAS, ids, executor);
}
