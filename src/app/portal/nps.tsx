"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { adiarNps, responderNps } from "./actions";

export function PesquisaNps({ escritorio }: { escritorio: string }) {
  const [estado, acao, pend] = useActionState(responderNps, null);
  const [, adiar] = useActionState(adiarNps, null);
  const [nota, setNota] = useState<number | null>(null);
  if (estado?.ok) return <p role="status" className="rounded-lg bg-status-entregue-bg p-4 text-sm text-status-entregue-fg">{estado.msg}</p>;
  return (
    <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">De 0 a 10, quanto você recomendaria o {escritorio} a um amigo ou colega?</h2>
      <form action={acao} className="space-y-3">
        <fieldset className="flex flex-wrap gap-1">
          <legend className="sr-only">Nota</legend>
          {Array.from({ length: 11 }, (_, i) => (
            <label key={i} className={`grid size-9 cursor-pointer place-items-center rounded-md border text-sm font-semibold ${nota === i ? "border-accent bg-accent text-on-accent" : "border-border-input hover:bg-surface-hover"}`}>
              <input type="radio" name="nota" value={i} className="sr-only" onChange={() => setNota(i)} required />
              {i}
            </label>
          ))}
        </fieldset>
        {nota !== null && <textarea name="comentario" rows={2} placeholder={nota <= 6 ? "O que podemos melhorar?" : "Quer comentar algo? (opcional)"} aria-label="Comentário" className={`${inputClasses} h-auto w-full py-2`} />}
        <div className="flex items-center gap-3">
          <Button type="submit" tamanho="sm" carregando={pend} disabled={nota === null}>Enviar</Button>
          {estado?.msg && <span role="alert" className="text-xs text-danger">{estado.msg}</span>}
        </div>
      </form>
      <form action={adiar}><button className="text-xs text-text-muted hover:underline">Agora não</button></form>
    </section>
  );
}
