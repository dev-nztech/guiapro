"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { alterarMinhaSenha } from "../usuarios/actions";

export function SenhaForm() {
  const [estado, acao, salvando] = useActionState(alterarMinhaSenha, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  const e = estado?.erros ?? {};
  return (
    <form ref={ref} action={acao} className="max-w-sm space-y-4 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">Alterar minha senha</h2>
      {estado?.msg && <p role="status" className="text-sm text-success">{estado.msg}</p>}
      <Field label="Senha atual" htmlFor="atual" erro={e.atual}><Input id="atual" name="atual" type="password" autoComplete="current-password" required /></Field>
      <Field label="Nova senha" htmlFor="nova" dica="Mínimo 8 caracteres" erro={e.nova}><Input id="nova" name="nova" type="password" autoComplete="new-password" required /></Field>
      <Field label="Repita a nova senha" htmlFor="confirma" erro={e.confirma}><Input id="confirma" name="confirma" type="password" autoComplete="new-password" required /></Field>
      <Button type="submit" variante="primary" carregando={salvando}>Salvar senha</Button>
    </form>
  );
}
