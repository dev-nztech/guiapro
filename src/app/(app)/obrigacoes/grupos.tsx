"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { salvarGrupoObrigacoes } from "./actions";

function Linha({ g }: { g?: { id: number; nome: string; n: number } }) {
  const [estado, acao, pend] = useActionState(salvarGrupoObrigacoes, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok && !g) ref.current?.reset(); }, [estado, g]);
  return (
    <form ref={ref} action={acao} className="flex flex-wrap items-center gap-2">
      {g && <input type="hidden" name="id" value={g.id} />}
      <input type="hidden" name="excluir" value="0" />
      <input name="nome" defaultValue={g?.nome ?? ""} required placeholder="Novo grupo (ex.: Federais)" aria-label="Nome do grupo" className={`${inputClasses} h-8! w-64! text-sm`} />
      {g && <span className="text-xs text-text-muted">{g.n} obrigação(ões)</span>}
      <Button type="submit" tamanho="sm" variante={g ? "secondary" : "primary"} carregando={pend}>{g ? "Salvar" : "Incluir"}</Button>
      {g && <Button type="submit" tamanho="sm" variante="ghost" onClick={(e) => { const f = e.currentTarget.form; if (f) (f.elements.namedItem("excluir") as HTMLInputElement).value = "1"; }}>Excluir</Button>}
      {estado?.msg && !estado.ok && <span role="alert" className="text-xs text-danger">{estado.msg}</span>}
    </form>
  );
}

export function GruposObrigacoes({ grupos }: { grupos: { id: number; nome: string; n: number }[] }) {
  return (
    <div className="space-y-2">
      {grupos.map((g) => <Linha key={g.id} g={g} />)}
      <Linha />
    </div>
  );
}
