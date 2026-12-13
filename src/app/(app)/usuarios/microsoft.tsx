"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { desvincularMicrosoft } from "./actions";

/** Ficha do usuário: mostra se há conta Microsoft vinculada e permite desvincular. */
export function ContaMicrosoft({ id, vinculada }: { id: number; vinculada: boolean }) {
  const [estado, acao, pend] = useActionState(desvincularMicrosoft, null);
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-4 shadow-sm">
      <div className="text-sm">
        <h2 className="font-semibold">Conta Microsoft</h2>
        <p className="text-xs text-text-muted">
          {vinculada
            ? "Vinculada: este usuário pode entrar com o botão \"Entrar com Microsoft\"."
            : "Nenhuma conta vinculada. Se o login com Microsoft estiver ligado, o vínculo é feito no primeiro acesso, pelo e-mail."}
        </p>
        {estado?.msg && <p role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</p>}
      </div>
      {vinculada && (
        <form action={acao} onSubmit={(e) => confirmarEnvio(e, { titulo: "Desvincular conta Microsoft", mensagem: "O usuário continua existindo. No próximo login com Microsoft, a conta com o mesmo e-mail será vinculada de novo.", confirmar: "Desvincular" })}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Desvincular</Button>
        </form>
      )}
    </section>
  );
}
