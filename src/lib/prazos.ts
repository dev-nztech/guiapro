// Motor de prazos — funções puras, sem banco e sem fuso.
// Datas são strings ISO "YYYY-MM-DD"; a aritmética usa Date em UTC para não sofrer com fuso/horário de verão.

export type TipoPrazo = "nao_tem" | "dia_util" | "ultimo_dia_util" | "dia_fixo";
export type DiaNaoUtil = "antecipar" | "postergar" | "manter";
export type CompetenciaRef =
  | "mes_anterior"
  | "2_meses_antes"
  | "3_meses_antes"
  | "ano_anterior"
  | "ano_atual"
  | "mes_atual"
  | "mes_seguinte";

export interface RegraMes {
  tipo: TipoPrazo;
  dia: number | null;
}

export interface OpcoesCalendario {
  sabadoUtil: boolean;
  /** Conjunto de datas ISO que são feriado para a empresa (nacional + estadual + municipal). */
  feriados: ReadonlySet<string>;
}

export interface RegraObrigacao extends OpcoesCalendario {
  diaNaoUtil: DiaNaoUtil;
  lembrarDiasAntes: number;
  tipoDiasAntes: "uteis" | "corridos";
}

// ---------- utilitários de data ----------

export function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDias(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

export function isoDe(ano: number, mes: number, dia: number): string {
  return toIso(new Date(Date.UTC(ano, mes - 1, dia)));
}

/** Soma meses a (ano, mes) e devolve o novo par. mes é 1–12. */
export function somaMeses(ano: number, mes: number, n: number): { ano: number; mes: number } {
  const total = ano * 12 + (mes - 1) + n;
  return { ano: Math.floor(total / 12), mes: (total % 12) + 1 };
}

// ---------- dia útil ----------

export function ehDiaUtil(iso: string, op: OpcoesCalendario): boolean {
  const dow = fromIso(iso).getUTCDay(); // 0 domingo, 6 sábado
  if (dow === 0) return false;
  if (dow === 6 && !op.sabadoUtil) return false;
  return !op.feriados.has(iso);
}

export function proximoDiaUtil(iso: string, op: OpcoesCalendario): string {
  let d = iso;
  while (!ehDiaUtil(d, op)) d = addDias(d, 1);
  return d;
}

export function anteriorDiaUtil(iso: string, op: OpcoesCalendario): string {
  let d = iso;
  while (!ehDiaUtil(d, op)) d = addDias(d, -1);
  return d;
}

/** Recua n dias úteis a partir de iso (iso não conta). */
export function recuaDiasUteis(iso: string, n: number, op: OpcoesCalendario): string {
  let d = iso;
  let faltam = n;
  while (faltam > 0) {
    d = addDias(d, -1);
    if (ehDiaUtil(d, op)) faltam--;
  }
  return d;
}

// ---------- prazo legal ----------

/**
 * Prazo legal de uma obrigação no mês de vencimento (ano, mes).
 * Retorna null quando o mês está configurado como "nao_tem".
 */
export function calcularPrazoLegal(
  ano: number,
  mes: number,
  regra: RegraMes,
  op: OpcoesCalendario & { diaNaoUtil: DiaNaoUtil },
): string | null {
  switch (regra.tipo) {
    case "nao_tem":
      return null;

    case "dia_util": {
      const n = regra.dia ?? 1;
      const ultimo = diasNoMes(ano, mes);
      let contador = 0;
      let ultimoUtil: string | null = null;
      for (let dia = 1; dia <= ultimo; dia++) {
        const iso = isoDe(ano, mes, dia);
        if (ehDiaUtil(iso, op)) {
          contador++;
          ultimoUtil = iso;
          if (contador === n) return iso;
        }
      }
      // Mês com menos dias úteis que n: usa o último dia útil do mês.
      return ultimoUtil ?? anteriorDiaUtil(isoDe(ano, mes, ultimo), op);
    }

    case "ultimo_dia_util":
      return anteriorDiaUtil(isoDe(ano, mes, diasNoMes(ano, mes)), op);

    case "dia_fixo": {
      const dia = Math.min(regra.dia ?? 1, diasNoMes(ano, mes));
      const iso = isoDe(ano, mes, dia);
      if (ehDiaUtil(iso, op)) return iso;
      if (op.diaNaoUtil === "antecipar") return anteriorDiaUtil(iso, op);
      if (op.diaNaoUtil === "postergar") return proximoDiaUtil(iso, op);
      return iso;
    }
  }
}

// ---------- prazo técnico ----------

export function calcularPrazoTecnico(prazoLegal: string, regra: RegraObrigacao): string {
  if (regra.lembrarDiasAntes <= 0) return prazoLegal;
  if (regra.tipoDiasAntes === "corridos") return addDias(prazoLegal, -regra.lembrarDiasAntes);
  return recuaDiasUteis(prazoLegal, regra.lembrarDiasAntes, regra);
}

// ---------- competência ----------

/** Competência (sempre dia 1) da demanda que vence em (ano, mes). */
export function calcularCompetencia(ano: number, mes: number, ref: CompetenciaRef): string {
  switch (ref) {
    case "mes_atual":
      return isoDe(ano, mes, 1);
    case "mes_anterior": {
      const r = somaMeses(ano, mes, -1);
      return isoDe(r.ano, r.mes, 1);
    }
    case "2_meses_antes": {
      const r = somaMeses(ano, mes, -2);
      return isoDe(r.ano, r.mes, 1);
    }
    case "3_meses_antes": {
      const r = somaMeses(ano, mes, -3);
      return isoDe(r.ano, r.mes, 1);
    }
    case "mes_seguinte": {
      const r = somaMeses(ano, mes, 1);
      return isoDe(r.ano, r.mes, 1);
    }
    case "ano_atual":
      return isoDe(ano, 1, 1);
    case "ano_anterior":
      return isoDe(ano - 1, 1, 1);
  }
}

// ---------- demanda completa ----------

export interface PrazoDemanda {
  competencia: string;
  prazoLegal: string;
  prazoTecnico: string;
}

export function calcularDemanda(
  ano: number,
  mes: number,
  regraMes: RegraMes,
  regra: RegraObrigacao,
  competenciaRef: CompetenciaRef,
): PrazoDemanda | null {
  const prazoLegal = calcularPrazoLegal(ano, mes, regraMes, regra);
  if (!prazoLegal) return null;
  return {
    competencia: calcularCompetencia(ano, mes, competenciaRef),
    prazoLegal,
    prazoTecnico: calcularPrazoTecnico(prazoLegal, regra),
  };
}

/** "Atrasada" é derivado, não gravado. */
export function estaAtrasada(status: string, prazoLegal: string, hojeIso: string): boolean {
  return status === "pendente" && prazoLegal < hojeIso;
}
