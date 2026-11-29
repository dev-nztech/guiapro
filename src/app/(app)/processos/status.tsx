import type { StatusProcesso } from "@/data/processos";
import { rotuloStatusProcesso } from "@/data/processos";

const cores: Record<StatusProcesso | "atrasado", string> = {
  em_andamento: "bg-status-pendente-bg text-status-pendente-fg",
  concluido: "bg-status-entregue-bg text-status-entregue-fg",
  suspenso: "bg-status-justificada-bg text-status-justificada-fg",
  desistencia: "bg-status-dispensada-bg text-status-dispensada-fg",
  atrasado: "bg-status-atrasada-bg text-status-atrasada-fg",
};

export function StatusProcessoBadge({ status, atrasado }: { status: StatusProcesso; atrasado?: boolean }) {
  const chave = atrasado && status === "em_andamento" ? "atrasado" : status;
  return (
    <span className={`inline-flex items-center rounded-pill px-2 py-0.5 text-xs font-semibold ${cores[chave]}`}>
      {chave === "atrasado" ? "Atrasado" : rotuloStatusProcesso[status]}
    </span>
  );
}

export function Progresso({ feitos, total }: { feitos: number; total: number }) {
  const pct = total ? Math.round((feitos / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2" title={`${feitos} de ${total} passo(s)`}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-hover" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso">
        <div className="h-full bg-success" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-text-muted">{feitos}/{total}</span>
    </div>
  );
}
