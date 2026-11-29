"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea, inputClasses } from "@/components/ui/field";
import { avaliar, responderPortal } from "../../actions";

export function ResponderPortalForm({ id, finalizada }: { id: number; finalizada: boolean }) {
  const [estado, acao, pend] = useActionState(responderPortal, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <form ref={ref} action={acao} className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="texto" className="text-sm font-semibold">{finalizada ? "Escrever de novo (reabre a solicitação)" : "Responder"}</label>
      <Textarea id="texto" name="texto" rows={4} required />
      <div className="flex flex-wrap items-center gap-3">
        <input type="file" name="arquivos" multiple aria-label="Anexar arquivos" className="text-sm" />
        <Button type="submit" carregando={pend}>Enviar</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}

export function AvaliarForm({ id, atual }: { id: number; atual: number | null }) {
  const [estado, acao, pend] = useActionState(avaliar, null);
  const [nota, setNota] = useState(atual ?? 0);
  return (
    <form action={acao} className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="nota" value={nota} />
      <p className="text-sm font-semibold">Como foi o atendimento?</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Nota de 1 a 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={nota === n} aria-label={`${n} estrela(s)`} onClick={() => setNota(n)} className="p-1">
            <Star className={`size-6 ${n <= nota ? "fill-warning text-warning" : "text-text-muted"}`} aria-hidden />
          </button>
        ))}
      </div>
      <input name="comentario" placeholder="Comentário (opcional)" maxLength={500} className={inputClasses} aria-label="Comentário" />
      <div className="flex items-center gap-3">
        <Button type="submit" variante="secondary" carregando={pend} disabled={!nota}>{atual ? "Atualizar avaliação" : "Avaliar"}</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}
