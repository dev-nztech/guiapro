"use client";
import { useActionState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { salvarGrupoEmpresa } from "./actions";

type Grupo = { id: number | null; nome: string; n: number };

function Linha({ g, padrao }: { g?: Grupo; padrao: string }) {
  const [estado, acao, pend] = useActionState(salvarGrupoEmpresa, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok && !g) ref.current?.reset(); }, [estado, g]);
  const fixo = g && (g.id == null || g.nome.toLowerCase() === padrao.toLowerCase());
  const empresas = g && (
    <Link href={`/empresas/relatorio?grupo=${encodeURIComponent(g.nome)}`} className="text-xs text-link hover:underline">{g.n} empresa(s)</Link>
  );
  if (fixo)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${inputClasses} flex h-8! w-64! items-center bg-surface-alt text-sm`}>{g.nome}</span>
        {empresas}
        <span className="text-xs text-text-muted">padrão: empresas sem grupo ficam aqui</span>
      </div>
    );
  return (
    <form ref={ref} action={acao} className="flex flex-wrap items-center gap-2">
      {g && <input type="hidden" name="id" value={g.id ?? ""} />}
      <input type="hidden" name="excluir" value="0" />
      <input name="nome" defaultValue={g?.nome ?? ""} required maxLength={80} placeholder="Novo grupo (ex.: Grupo Silva)" aria-label="Nome do grupo de empresas" className={`${inputClasses} h-8! w-64! text-sm`} />
      {empresas}
      <Button type="submit" tamanho="sm" variante={g ? "secondary" : "primary"} carregando={pend}>{g ? "Salvar" : "Incluir"}</Button>
      {g && (
        <Button type="submit" tamanho="sm" variante="ghost" onClick={(e) => { const f = e.currentTarget.form; if (f) (f.elements.namedItem("excluir") as HTMLInputElement).value = "1"; }}>
          Excluir
        </Button>
      )}
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-text-muted" : "text-danger"}`}>{estado.msg}</span>}
    </form>
  );
}

export function GruposEmpresa({ grupos, padrao }: { grupos: Grupo[]; padrao: string }) {
  return (
    <div className="space-y-2">
      {grupos.map((g) => <Linha key={g.id ?? `padrao-${g.nome}`} g={g} padrao={padrao} />)}
      <Linha padrao={padrao} />
    </div>
  );
}
