"use client";
import { useState, useTransition } from "react";
import { History, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { gerarAgora } from "./actions";

export function GerarDemandasButton() {
  const [pendente, iniciar] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [retro, setRetro] = useState(false);
  const [desde, setDesde] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      {msg && <span role="status" className="text-xs text-text-muted">{msg}</span>}
      {retro && (
        <label className="flex items-center gap-2 text-xs">
          Desde
          <input type="month" value={desde} onChange={(e) => setDesde(e.target.value)} className={`${inputClasses} w-40`} aria-label="Gerar retroativo desde o mês" />
        </label>
      )}
      <Button
        variante="secondary"
        carregando={pendente}
        onClick={() => iniciar(async () => setMsg((await gerarAgora(retro && desde ? desde : undefined)).msg ?? null))}
      >
        <RefreshCw className="size-4" aria-hidden /> {retro ? "Gerar retroativo" : "Gerar demandas"}
      </Button>
      <Button variante="ghost" tamanho="sm" onClick={() => setRetro((r) => !r)} aria-pressed={retro} title="Gerar também meses anteriores">
        <History className="size-4" aria-hidden /> {retro ? "Cancelar retroativo" : "Retroativo"}
      </Button>
    </div>
  );
}
