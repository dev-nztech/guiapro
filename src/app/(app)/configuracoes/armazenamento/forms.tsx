"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { moverOrfaos } from "./actions";

export function MoverOrfaos({ n }: { n: number }) {
  const [estado, acao, pend] = useActionState(moverOrfaos, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend} disabled={!n}>Mover {n} órfão(s) para a pasta _orfaos</Button>
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
    </form>
  );
}
