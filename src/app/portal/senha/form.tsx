"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { trocarSenha } from "../actions";

export function SenhaPortalForm() {
  const [estado, acao, pend] = useActionState(trocarSenha, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  const e = estado?.erros ?? {};
  return (
    <form ref={ref} action={acao} className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      {estado?.msg && <p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</p>}
      <Field label="Senha atual" htmlFor="atual" erro={e.atual}><Input id="atual" name="atual" type="password" autoComplete="current-password" required /></Field>
      <Field label="Nova senha" htmlFor="nova" erro={e.nova} dica="Mínimo de 8 caracteres"><Input id="nova" name="nova" type="password" autoComplete="new-password" required /></Field>
      <Field label="Repita a nova senha" htmlFor="confirma" erro={e.confirma}><Input id="confirma" name="confirma" type="password" autoComplete="new-password" required /></Field>
      <Button type="submit" carregando={pend}>Salvar</Button>
    </form>
  );
}
