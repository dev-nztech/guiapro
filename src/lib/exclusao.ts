/**
 * Exclusão segura (empresas, obrigações): só apaga o que não tem movimento no sistema.
 * Cada módulo define seus vínculos (chave → [singular, plural]) e conta quantos existem por item.
 */
export type RotulosVinculo = Record<string, readonly [string, string]>;
export type Contagens = Partial<Record<string, number>>;

/** Textos do tipo de item (os dois tipos atuais são femininos: empresa, obrigação). */
export type TipoExclusao = {
  singular: string;
  plural: string;
  /** base do link do item bloqueado, ex.: "/empresas" */
  href: string;
  /** exemplos de movimento, para a confirmação */
  movimento: string;
  /** alternativa à exclusão, ex.: "inative a empresa" */
  alternativa: string;
};

export const TIPO_EMPRESA: TipoExclusao = {
  singular: "empresa",
  plural: "empresas",
  href: "/empresas",
  movimento: "demandas, processos, solicitações, arquivos...",
  alternativa: "inative a empresa",
};

export const TIPO_OBRIGACAO: TipoExclusao = {
  singular: "obrigação",
  plural: "obrigações",
  href: "/obrigacoes",
  movimento: "demandas ou documentos do e-Contínuo",
  alternativa: "deixe a obrigação inativa",
};

export type ResultadoExclusao = { erro?: string; excluidas: string[]; bloqueadas: { id: number; nome: string; motivos: string[] }[] } | null;

/** Lista legível dos vínculos encontrados, ex.: ["3 demandas", "1 processo"]. Vazia = pode excluir. */
export function descreverContagens(rotulos: RotulosVinculo, v: Contagens): string[] {
  const out: string[] = [];
  for (const k of Object.keys(rotulos)) {
    const n = v[k] ?? 0;
    if (n > 0) out.push(`${n} ${rotulos[k][n === 1 ? 0 : 1]}`);
  }
  return out;
}

/** Ids válidos vindos do formulário (sem repetição, no máximo 500). */
export function idsDoFormulario(valores: unknown[]): number[] {
  return [...new Set(valores.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
}
