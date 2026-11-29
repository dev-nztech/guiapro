"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { bloquearEmail, desbloquearEmail } from "./actions";

export function BloquearForm() {
  const [estado, acao, pend] = useActionState(bloquearEmail, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={acao} className="grid items-end gap-3 md:grid-cols-[2fr_1fr_auto]">
      <Field label="E-mails (um por linha ou separados por vírgula)" htmlFor="emails"><Textarea id="emails" name="emails" rows={2} required /></Field>
      <Field label="Motivo" htmlFor="motivo"><Input id="motivo" name="motivo" placeholder="Ex.: pediu para não receber" /></Field>
      <div className="flex flex-col gap-1">
        <Button type="submit" carregando={pend}>Bloquear</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}

export function Desbloquear({ id }: { id: number }) {
  const [, acao, pend] = useActionState(desbloquearEmail, null);
  return (
    <form action={acao}><input type="hidden" name="id" value={id} /><Button type="submit" variante="ghost" tamanho="sm" carregando={pend}>Desbloquear</Button></form>
  );
}
