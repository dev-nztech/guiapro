import { rotuloStatusSol, type StatusSolicitacao } from "@/data/solicitacoes";

const cores: Record<StatusSolicitacao, string> = {
  aberta: "bg-status-atrasada-bg text-status-atrasada-fg",
  em_andamento: "bg-status-pendente-bg text-status-pendente-fg",
  aguardando_cliente: "bg-status-justificada-bg text-status-justificada-fg",
  finalizada: "bg-status-entregue-bg text-status-entregue-fg",
};

export function StatusSolBadge({ status }: { status: StatusSolicitacao }) {
  return <span className={`inline-flex rounded-pill px-2 py-0.5 text-xs font-semibold ${cores[status]}`}>{rotuloStatusSol[status]}</span>;
}
