"use client";
import { useState, useTransition } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { baixaRapida, dispensaRapida, type Resultado } from "./actions";

export function AcoesLinha({ id, descricao, exigirRobo, podeDispensar }: { id: number; descricao: string; exigirRobo: boolean; podeDispensar: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const rodar = (fn: (id: number) => Promise<Resultado>) =>
    iniciar(async () => {
      const r = await fn(id);
      setErro(r.ok ? null : r.msg);
      setConfirmando(false);
    });

  return (
    <div className="flex items-center justify-end gap-1">
      {erro && <span role="alert" className="mr-2 max-w-48 text-xs text-danger">{erro}</span>}
      {confirmando ? (
        <>
          <span className="text-xs text-text-muted">Dispensar?</span>
          <button className="rounded-sm px-2 py-1 text-xs font-semibold text-danger hover:bg-status-atrasada-bg" disabled={pendente} onClick={() => rodar(dispensaRapida)}>Sim</button>
          <button className="rounded-sm px-2 py-1 text-xs text-text-muted hover:bg-surface-hover" onClick={() => setConfirmando(false)}>Não</button>
        </>
      ) : (
        <>
          {podeDispensar && (
            <button
              className="grid size-7 place-items-center rounded-md text-text-muted hover:text-danger disabled:opacity-50"
              aria-label={`Dispensar ${descricao}`}
              title="Dispensar"
              disabled={pendente}
              onClick={() => setConfirmando(true)}
            >
              <XCircle className="size-4" aria-hidden />
            </button>
          )}
          <button
            className="grid size-7 place-items-center rounded-md text-text-muted hover:text-success disabled:opacity-50"
            aria-label={`Dar baixa rápida em ${descricao}`}
            title={exigirRobo ? "Esta obrigação só é baixada pelo robô" : "Baixa rápida (sem documento)"}
            disabled={pendente || exigirRobo}
            onClick={() => rodar(baixaRapida)}
          >
            <CheckCircle2 className="size-4" aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}
