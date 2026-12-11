/**
 * Exclusão segura de obrigação: só pode excluir a que não tem movimento (demandas ou documentos do e-Contínuo).
 * O cadastro dela vai junto: prazos por mês, marcação nas empresas, ligação com regimes e com templates do e-Contínuo.
 */
import { descreverContagens } from "./exclusao";

export const VINCULOS_OBRIGACAO = {
  demandas: ["demanda", "demandas"],
  roboDocumentos: ["documento do e-Contínuo", "documentos do e-Contínuo"],
} as const;

export type ChaveVinculoObrigacao = keyof typeof VINCULOS_OBRIGACAO;
export type VinculosObrigacao = Partial<Record<ChaveVinculoObrigacao, number>>;

export function descreverVinculosObrigacao(v: VinculosObrigacao): string[] {
  return descreverContagens(VINCULOS_OBRIGACAO, v);
}

/** O que sai junto com a obrigação (só informativo), ex.: ["marcada em 12 empresas", "ligada a 2 regimes"]. */
export function descreverCadastroObrigacao(c: { empresas: number; regimes: number; templates: number }): string[] {
  const out: string[] = [];
  if (c.empresas) out.push(`marcada em ${c.empresas} ${c.empresas === 1 ? "empresa" : "empresas"}`);
  if (c.regimes) out.push(`ligada a ${c.regimes} ${c.regimes === 1 ? "regime" : "regimes"}`);
  if (c.templates) out.push(`ligada a ${c.templates} ${c.templates === 1 ? "template" : "templates"} do e-Contínuo`);
  return out;
}
