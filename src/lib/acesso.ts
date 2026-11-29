// Janela de acesso por usuário (dias da semana e horário), no fuso de Brasília. Puro e testado.

export interface Janela { dias: string | null; inicio: string | null; fim: string | null }

/** Dia da semana (0 = domingo) e "HH:MM:SS" de um instante em Brasília. */
export function agoraBrasilia(d = new Date()): { dia: number; hora: string } {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p("weekday"));
  return { dia, hora: `${p("hour")}:${p("minute")}:${p("second")}` };
}

export function dentroDaJanela(j: Janela, agora = agoraBrasilia()): boolean {
  if (j.dias) {
    const dias = j.dias.split(",").map(Number);
    if (!dias.includes(agora.dia)) return false;
  }
  if (j.inicio && j.fim) {
    // janela normal (08:00–18:00) ou virando a noite (22:00–06:00)
    return j.inicio <= j.fim ? agora.hora >= j.inicio && agora.hora <= j.fim : agora.hora >= j.inicio || agora.hora <= j.fim;
  }
  return true;
}

const NOMES = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export function descreverJanela(j: Janela): string {
  const dias = j.dias ? j.dias.split(",").map((d) => NOMES[Number(d)]).join(", ") : "todos os dias";
  const horas = j.inicio && j.fim ? `das ${j.inicio.slice(0, 5)} às ${j.fim.slice(0, 5)}` : "a qualquer hora";
  return `${dias}, ${horas}`;
}
