import { CircleDollarSign } from "lucide-react";

export type StatusVisual = "pendente" | "atrasada" | "entregue" | "dispensada" | "justificada";

const estilos: Record<StatusVisual, string> = {
  pendente: "bg-status-pendente-bg text-status-pendente-fg",
  atrasada: "bg-status-atrasada-bg text-status-atrasada-fg",
  entregue: "bg-status-entregue-bg text-status-entregue-fg",
  dispensada: "bg-status-dispensada-bg text-status-dispensada-fg",
  justificada: "bg-status-justificada-bg text-status-justificada-fg",
};
const rotulos: Record<StatusVisual, string> = {
  pendente: "Pendente",
  atrasada: "Atrasada",
  entregue: "Entregue",
  dispensada: "Dispensada",
  justificada: "Justificada",
};

export function StatusBadge({ status, multa = false }: { status: StatusVisual; multa?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs font-semibold ${estilos[status]}`}>
      <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {rotulos[status]}
      {multa && status === "atrasada" && <CircleDollarSign className="size-3 text-multa" aria-label="Sujeita a multa" />}
    </span>
  );
}
