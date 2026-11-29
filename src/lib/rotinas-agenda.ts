// Agenda das rotinas e regra de atraso (puro, testado em rotinas-agenda.test.ts).

export interface InfoRotina {
  titulo: string;
  /** linha do crontab (horário de Brasília, com TZ=America/Sao_Paulo no contêiner) */
  cron: string;
  quando: string;
  /** passou disso sem um "ok", a tela mostra atraso e (se ligado) sai o aviso por e-mail. 0 = não vigia */
  alertaAposHoras: number;
  /** tempo limite em segundos (o mesmo do docker/crontab) */
  limite: number;
  /** manda e-mail para clientes ou equipe: "Rodar agora" pede confirmação reforçada */
  enviaEmail?: boolean;
}

export const ROTINAS: Record<string, InfoRotina> = {
  "gerar-demandas": { titulo: "Gerar demandas do mês", cron: "30 0 * * *", quando: "todo dia às 00:30", alertaAposHoras: 26, limite: 3600 },
  "gerar-processos": { titulo: "Iniciar processos recorrentes", cron: "0 1 * * *", quando: "todo dia às 01:00", alertaAposHoras: 26, limite: 3600 },
  "enviar-fila": { titulo: "Enviar guias da fila (e-mail/WhatsApp)", cron: "*/15 6-20 * * 1-6", quando: "a cada 15 min, das 06:00 às 20:45, de segunda a sábado", alertaAposHoras: 40, limite: 840, enviaEmail: true },
  "relatorio-certificados": { titulo: "Relatório de certificados aos administradores", cron: "15 7 * * *", quando: "todo dia às 07:15", alertaAposHoras: 26, limite: 1800, enviaEmail: true },
  "avisar-certificados": { titulo: "Avisos de certificados digitais", cron: "30 7 * * *", quando: "todo dia às 07:30", alertaAposHoras: 26, limite: 1800, enviaEmail: true },
  "cobrar-documentos": { titulo: "AC Docs: cobranças e lembretes", cron: "0 8 * * *", quando: "todo dia às 08:00", alertaAposHoras: 26, limite: 1800, enviaEmail: true },
  "lembrar-vencimentos": { titulo: "Lembrete de guias a vencer", cron: "30 8 * * *", quando: "todo dia às 08:30", alertaAposHoras: 26, limite: 1800, enviaEmail: true },
  "planejamento-semanal": { titulo: "Planejamento semanal por e-mail", cron: "0 7 * * 1", quando: "segunda-feira às 07:00", alertaAposHoras: 24 * 7 + 2, limite: 1800, enviaEmail: true },
  backup: { titulo: "Backup do banco e dos anexos", cron: "0 23 * * *", quando: "todo dia às 23:00", alertaAposHoras: 26, limite: 7200 },
  "robo-guias": { titulo: "Robô de guias em pasta do servidor (opcional)", cron: "*/5 * * * *", quando: "a cada 5 min (só se ROBO_PASTA estiver definida)", alertaAposHoras: 0, limite: 280 },
};

/**
 * Rotinas em atraso: sem sucesso dentro do intervalo esperado. Quem nunca rodou só conta como atrasada
 * depois que o vigia está ativo há esse intervalo (evita alarme logo após a instalação).
 */
export function rotinasAtrasadas(sucesso: Map<string, Date | null>, vigiaDesde: Date | null, agora = Date.now()): string[] {
  return Object.entries(ROTINAS)
    .filter(([nome, info]) => {
      if (info.alertaAposHoras <= 0) return false;
      const lim = info.alertaAposHoras * 3_600_000;
      const ok = sucesso.get(nome);
      if (ok) return agora - ok.getTime() > lim;
      return Boolean(vigiaDesde) && agora - vigiaDesde!.getTime() > lim;
    })
    .map(([nome]) => nome);
}

