"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { salvarCustos } from "../actions";

export function CustosForm({ usuarios }: { usuarios: { id: number; nome: string; custo: number | null; minutos: number }[] }) {
  const [estado, acao, pend] = useActionState(salvarCustos, null);
  return (
    <form action={acao} className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-text-muted">
            <tr>
              <th className="py-1 font-semibold">Colaborador</th>
              <th className="py-1 font-semibold">Custo mensal (R$)</th>
              <th className="py-1 font-semibold">Minutos úteis por dia</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-t border-border">
                <td className="py-2">{u.nome}<input type="hidden" name="u_id" value={u.id} /></td>
                <td className="py-2">
                  <input name="u_custo" inputMode="decimal" aria-label={`Custo mensal de ${u.nome}`} defaultValue={u.custo != null ? (u.custo / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""} className={`${inputClasses} w-40`} />
                </td>
                <td className="py-2">
                  <input name="u_min" type="number" min={0} max={1440} aria-label={`Minutos úteis de ${u.nome}`} defaultValue={u.minutos} className={`${inputClasses} w-28`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variante="primary" carregando={pend}>Salvar</Button>
        {estado?.msg && <span role="status" className="text-sm text-success">{estado.msg}</span>}
      </div>
    </form>
  );
}
