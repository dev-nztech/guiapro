"use client";
import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClasses } from "@/components/ui/field";
import { replicarMarcacoes } from "../replicar-actions";
import { excluirEmpresaDefinitivo } from "../actions";

export function Replicar({ origem, empresas }: { origem: number; empresas: { id: number; nome: string }[] }) {
  const [estado, acao, pend] = useActionState(replicarMarcacoes, null);
  const [q, setQ] = useState("");
  const lista = useMemo(() => empresas.filter((e) => e.id !== origem && e.nome.toLowerCase().includes(q.toLowerCase())).slice(0, 300), [empresas, origem, q]);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="origem" value={origem} />
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="responsaveis" defaultChecked /> Responsáveis por departamento</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="contatos" /> Marcações dos contatos (mesmo e-mail)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="criarContatos" /> Criar os contatos que faltarem</label>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar empresas" aria-label="Filtrar empresas de destino" className={`${inputClasses} max-w-sm`} />
      <div className="max-h-48 overflow-y-auto rounded-md border border-border p-2 text-sm">
        {lista.map((e) => <label key={e.id} className="flex items-center gap-2 py-0.5"><input type="checkbox" name="destinos" value={e.id} /> {e.nome}</label>)}
        {lista.length === 0 && <span className="text-xs text-text-muted">Nenhuma outra empresa.</span>}
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" variante="secondary" carregando={pend}>Replicar</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}

export function ExcluirDefinitivo({ id }: { id: number }) {
  const [estado, acao, pend] = useActionState(excluirEmpresaDefinitivo, null);
  return (
    <form action={acao} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Digite o CNPJ/CPF para confirmar" htmlFor="confirmacao"><Input id="confirmacao" name="confirmacao" required inputMode="numeric" autoComplete="off" className="w-full sm:w-56" /></Field>
      <Button type="submit" variante="danger" carregando={pend}>Excluir definitivamente</Button>
      {estado?.msg && <span role="alert" className="text-xs text-danger">{estado.msg}</span>}
    </form>
  );
}
