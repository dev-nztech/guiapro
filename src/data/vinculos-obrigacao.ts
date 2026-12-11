import "server-only";
import type { ChaveVinculoObrigacao, VinculosObrigacao } from "@/lib/vinculos-obrigacao";
import { contarPorConsultas, type Executor } from "./exclusao";

// movimento: bloqueia a exclusão
const MOVIMENTO: Record<ChaveVinculoObrigacao, string> = {
  demandas: "SELECT obrigacao_id id, COUNT(*) n FROM demandas WHERE obrigacao_id IN (?) GROUP BY obrigacao_id",
  roboDocumentos: "SELECT obrigacao_id id, COUNT(*) n FROM robo_documentos WHERE obrigacao_id IN (?) GROUP BY obrigacao_id",
};

// cadastro: sai junto (só para informar antes de excluir)
const CADASTRO = {
  empresas: "SELECT obrigacao_id id, COUNT(*) n FROM empresa_obrigacoes WHERE obrigacao_id IN (?) GROUP BY obrigacao_id",
  regimes: "SELECT obrigacao_id id, COUNT(*) n FROM regime_obrigacoes WHERE obrigacao_id IN (?) GROUP BY obrigacao_id",
  templates: "SELECT obrigacao_id id, COUNT(*) n FROM robo_template_obrigacoes WHERE obrigacao_id IN (?) GROUP BY obrigacao_id",
};

export function contarVinculosObrigacoes(ids: number[], executor?: Executor): Promise<Map<number, VinculosObrigacao>> {
  return contarPorConsultas(MOVIMENTO, ids, executor);
}

export async function contarCadastroObrigacao(id: number): Promise<{ empresas: number; regimes: number; templates: number }> {
  const c = (await contarPorConsultas(CADASTRO, [id])).get(id) ?? {};
  return { empresas: c.empresas ?? 0, regimes: c.regimes ?? 0, templates: c.templates ?? 0 };
}
