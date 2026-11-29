"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { salvarAlocacao } from "./actions";

interface Props {
  obrigacaoId: number;
  empresas: { id: number; nome: string; codigo: number | null; regime: string | null; vinculada: boolean; dataUnica?: string | null }[];
  tarefa?: boolean;
}

export function AlocarForm({ obrigacaoId, empresas, tarefa = false }: Props) {
  const [estado, acao, salvando] = useActionState(salvarAlocacao, null);
  const marcar = (v: boolean) =>
    document.querySelectorAll<HTMLInputElement>('#alocar input[name="empresas"]').forEach((c) => (c.checked = v));
  if (!empresas.length) return <p className="rounded-lg bg-surface p-6 text-center text-sm text-text-muted shadow-sm">Nenhuma empresa ativa com esses filtros.</p>;
  return (
    <form id="alocar" action={acao} className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
      <input type="hidden" name="obrigacaoId" value={obrigacaoId} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-text-muted">{empresas.length} empresa(s) · {empresas.filter((e) => e.vinculada).length} já com a obrigação</span>
        <Button type="button" variante="ghost" tamanho="sm" onClick={() => marcar(true)}>Marcar todas</Button>
        <Button type="button" variante="ghost" tamanho="sm" onClick={() => marcar(false)}>Desmarcar todas</Button>
        {tarefa ? (
          <label className="ml-auto flex items-center gap-2 text-xs">
            Data para todas as marcadas (sem data própria)
            <input type="date" name="dataTodas" className={`${inputClasses} w-40`} />
          </label>
        ) : (
          <label className="ml-auto flex items-center gap-2 text-xs">
            Novas a partir de
            <input type="month" name="aPartirDe" className={`${inputClasses} w-40`} />
          </label>
        )}
      </div>
      <ul className="grid max-h-[28rem] gap-1 overflow-y-auto sm:grid-cols-2">
        {empresas.map((e) => (
          <li key={e.id}>
            <input type="hidden" name="listadas" value={e.id} />
            <label className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-surface-hover">
              <input type="checkbox" name="empresas" value={e.id} defaultChecked={e.vinculada} />
              <span>{e.nome}</span>
              <span className="text-xs text-text-muted">{e.codigo ? `[${e.codigo}] ` : ""}{e.regime ?? ""}</span>
            </label>
            {tarefa && <input type="date" name={`data_${e.id}`} defaultValue={e.dataUnica ?? ""} aria-label={`Data da tarefa para ${e.nome}`} className={`${inputClasses} ml-8 h-7 w-40 text-xs`} />}
          </li>
        ))}
      </ul>
      <p className="text-xs text-text-muted">{tarefa ? "Tarefa agendada: gera uma demanda só, na data de cada empresa (ex.: renovar certificado, alvará). " : ""}Desmarcar tira a obrigação da empresa; as demandas que já existem continuam na lista.</p>
      <div className="flex items-center gap-3">
        <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}
