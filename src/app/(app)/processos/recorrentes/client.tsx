"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { Field, Input, inputClasses } from "@/components/ui/field";
import { gerarRecorrentesAgora } from "../actions";
import { alternarRecorrente, salvarRecorrente } from "./actions";
import { rotuloFrequencia } from "@/lib/recorrencia";

export function GerarAgora() {
  const [pend, iniciar] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {msg && <span role="status" className="text-xs text-text-muted">{msg}</span>}
      <Button variante="secondary" carregando={pend} onClick={() => iniciar(async () => setMsg((await gerarRecorrentesAgora())?.msg ?? null))}>
        <RefreshCw className="size-4" aria-hidden /> Iniciar os que venceram
      </Button>
    </div>
  );
}

export function AcoesRecorrente({ id, ativo }: { id: number; ativo: boolean }) {
  const [, acao, pend] = useActionState(alternarRecorrente, null);
  return (
    <form action={acao} className="inline-flex gap-1" onSubmit={(e) => {
      const campo = e.currentTarget.elements.namedItem("acao") as HTMLInputElement;
      if (campo.value === "excluir") confirmarEnvio(e, { mensagem: "Excluir esta recorrência? Os processos já iniciados continuam.", confirmar: "Excluir", perigo: true });
    }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="acao" defaultValue="" />
      <Button type="submit" onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("acao")) as HTMLInputElement).value = ativo ? "pausar" : "ativar"; }} variante="ghost" tamanho="sm" carregando={pend}>{ativo ? "Pausar" : "Reativar"}</Button>
      <Button type="submit" onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("acao")) as HTMLInputElement).value = "excluir"; }} variante="ghost" tamanho="sm">Excluir</Button>
    </form>
  );
}

interface Props {
  empresas: { id: number; nome: string; codigo: number | null }[];
  modelos: { id: number; nome: string }[];
  usuarios: { id: number; nome: string }[];
  hoje: string;
  meuId: number;
}

export function NovaRecorrencia({ empresas, modelos, usuarios, hoje, meuId }: Props) {
  const [estado, acao, pend] = useActionState(salvarRecorrente, null);
  const [filtro, setFiltro] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  const e = estado?.erros ?? {};
  const termo = filtro.trim().toLowerCase();
  if (!modelos.length) return <p className="rounded-lg bg-surface p-5 text-sm text-text-muted shadow-sm">Crie um modelo de processo antes de cadastrar recorrências.</p>;
  return (
    <form ref={ref} action={acao} className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">Nova recorrência</h2>
      {estado?.msg && <p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</p>}
      <div className="grid gap-4 md:grid-cols-4">
        <Field label="Modelo" htmlFor="r_modelo" erro={e.modeloId}>
          <select id="r_modelo" name="modeloId" required defaultValue="" className={inputClasses}>
            <option value="" disabled>Escolha…</option>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </Field>
        <Field label="Frequência" htmlFor="r_freq" erro={e.frequencia}>
          <select id="r_freq" name="frequencia" defaultValue="mensal" className={inputClasses}>
            {Object.entries(rotuloFrequencia).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </Field>
        <Field label="Primeiro início" htmlFor="r_data" erro={e.proximaData}>
          <Input id="r_data" name="proximaData" type="date" defaultValue={hoje} required />
        </Field>
        <Field label="Gestor" htmlFor="r_gestor">
          <select id="r_gestor" name="gestorId" defaultValue={meuId} className={inputClasses}>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold">Empresas {e.empresaId && <span className="font-normal text-danger">· {e.empresaId}</span>}</legend>
        <input type="search" value={filtro} onChange={(ev) => setFiltro(ev.target.value)} placeholder="Filtrar empresas" aria-label="Filtrar empresas" className={`${inputClasses} max-w-sm`} />
        <ul className="grid max-h-64 gap-1 overflow-y-auto sm:grid-cols-2">
          {empresas.map((x) => (
            <li key={x.id} hidden={Boolean(termo) && !x.nome.toLowerCase().includes(termo) && !String(x.codigo ?? "").includes(termo)}>
              <label className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-surface-hover">
                <input type="checkbox" name="empresaId" value={x.id} /> {x.nome} {x.codigo ? <span className="text-xs text-text-muted">[{x.codigo}]</span> : null}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <Button type="submit" carregando={pend}>Criar recorrência</Button>
    </form>
  );
}
