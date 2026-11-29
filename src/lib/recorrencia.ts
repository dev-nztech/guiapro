// Datas de processos recorrentes e prazos de passos (funções puras).
import { addDias, isoDe, diasNoMes } from "./prazos";

export type Frequencia = "mensal" | "bimestral" | "trimestral" | "semestral" | "anual";

export const mesesPorFrequencia: Record<Frequencia, number> = { mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };

export const rotuloFrequencia: Record<Frequencia, string> = {
  mensal: "Mensal",
  bimestral: "Bimestral",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
};

/** Mesma data N meses depois; dia 31 vira o último dia do mês quando ele não existe. */
export function somarMesesData(iso: string, meses: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return isoDe(ano, mes, Math.min(d, diasNoMes(ano, mes)));
}

export function proximaOcorrencia(iso: string, f: Frequencia): string {
  return somarMesesData(iso, mesesPorFrequencia[f]);
}

/** Todas as datas de início vencidas até `hoje` (no máximo `limite`), e a próxima depois delas. */
export function ocorrenciasVencidas(proxima: string, f: Frequencia, hoje: string, limite = 12): { datas: string[]; novaProxima: string } {
  const datas: string[] = [];
  let atual = proxima;
  while (atual <= hoje && datas.length < limite) {
    datas.push(atual);
    atual = proximaOcorrencia(atual, f);
  }
  return { datas, novaProxima: atual };
}

/** Prazo do passo: dias corridos depois do início. */
export function prazoDoPasso(inicio: string, dias: number): string {
  return addDias(inicio, dias);
}
