// Método APLA: contas puras (testáveis sem banco).
import { diasNoMes, ehDiaUtil, isoDe } from "./prazos";

export function diasUteisDoMes(ano: number, mes: number, feriados: Set<string>): number {
  let n = 0;
  for (let d = 1; d <= diasNoMes(ano, mes); d++) if (ehDiaUtil(isoDe(ano, mes, d), { sabadoUtil: false, feriados })) n++;
  return n;
}

/** Custo de um minuto do colaborador (centavos), dado o custo mensal e o tempo disponível no mês. */
export function custoPorMinuto(custoMensalCentavos: number | null, minutosDisponiveis: number): number | null {
  if (!custoMensalCentavos || minutosDisponiveis <= 0) return null;
  return custoMensalCentavos / minutosDisponiveis;
}

export function ocupacao(previstoMin: number, disponivelMin: number): number | null {
  return disponivelMin > 0 ? previstoMin / disponivelMin : null;
}

export function margem(honorarioCentavos: number | null, custoCentavos: number) {
  if (honorarioCentavos == null) return { valor: null, percentual: null };
  const valor = honorarioCentavos - custoCentavos;
  return { valor, percentual: honorarioCentavos > 0 ? valor / honorarioCentavos : null };
}

export const reais = (centavos: number | null | undefined) =>
  centavos == null ? "—" : (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const horas = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}`;

export const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`);
