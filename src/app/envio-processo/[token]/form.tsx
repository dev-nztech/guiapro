"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { enviarDocProcesso } from "./actions";

export function EnviarDoc({ token, docId }: { token: string; docId: number }) {
  const [estado, acao, pend] = useActionState(enviarDocProcesso, null);
  if (estado?.ok) return <p role="status" className="text-sm text-success">{estado.msg}</p>;
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="docId" value={docId} />
      <label className="sr-only" htmlFor={`a-${docId}`}>Arquivo</label>
      <input id={`a-${docId}`} name="arquivos" type="file" multiple required className="text-sm" />
      <Button type="submit" tamanho="sm" carregando={pend}>Enviar</Button>
      {estado?.msg && <span role="alert" className="text-xs text-danger">{estado.msg}</span>}
    </form>
  );
}
