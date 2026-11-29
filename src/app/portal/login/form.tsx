"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { entrar } from "../actions";

export function LoginPortalForm() {
  const [estado, acao, pend] = useActionState(entrar, null);
  return (
    <form action={acao} className="space-y-3">
      {estado?.msg && <p role="alert" className="text-sm text-danger">{estado.msg}</p>}
      <Field label="E-mail" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Senha" htmlFor="senha">
        <Input id="senha" name="senha" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" carregando={pend} className="w-full">Entrar</Button>
    </form>
  );
}
