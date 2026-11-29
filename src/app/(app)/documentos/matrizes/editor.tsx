"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClasses } from "@/components/ui/field";
import { salvarMatriz } from "../actions";

interface Item { chave: string; id: number | null; nome: string; descricao: string }
interface Props {
  matriz?: { id: number; nome: string; frequencia: "mensal" | "unica"; diaVencimento: number; lembrarDiasAntes: number; departamentoId: number | null; ativo: boolean };
  itensIniciais: Item[];
  empresaIds: number[];
  empresas: { id: number; nome: string; codigo: number | null }[];
  departamentos: { id: number; nome: string }[];
}

let seq = 0;
const novo = (): Item => ({ chave: `n${++seq}`, id: null, nome: "", descricao: "" });

export function EditorMatriz({ matriz, itensIniciais, empresaIds, empresas, departamentos }: Props) {
  const [estado, acao, pend] = useActionState(salvarMatriz, null);
  const [itens, setItens] = useState<Item[]>(itensIniciais.length ? itensIniciais : [novo()]);
  const [freq, setFreq] = useState(matriz?.frequencia ?? "mensal");
  const [filtro, setFiltro] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && !matriz && estado.id) router.push(`/documentos/matrizes/${estado.id}`);
  }, [estado, matriz, router]);
  const e = estado?.erros ?? {};
  const termo = filtro.trim().toLowerCase();
  const mudar = (i: number, campo: "nome" | "descricao", v: string) => setItens((xs) => xs.map((x, j) => (j === i ? { ...x, [campo]: v } : x)));
  const marcar = (v: boolean) => document.querySelectorAll<HTMLInputElement>('#matriz input[name="empresas"]').forEach((c) => {
    if (!c.closest("li")?.hidden) c.checked = v;
  });

  return (
    <form id="matriz" action={acao} className="space-y-4">
      {matriz && <input type="hidden" name="id" value={matriz.id} />}
      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-4">
        <div className="md:col-span-2">
          <Field label="Nome" htmlFor="nome" erro={e.nome}><Input id="nome" name="nome" defaultValue={matriz?.nome} required placeholder="Ex.: Documentos mensais da contabilidade" /></Field>
        </div>
        <Field label="Departamento" htmlFor="departamentoId">
          <select id="departamentoId" name="departamentoId" defaultValue={matriz?.departamentoId ?? ""} className={inputClasses}>
            <option value="">—</option>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={matriz?.ativo ?? true} /> Ativa</label>
        <Field label="Frequência" htmlFor="frequencia">
          <select id="frequencia" name="frequencia" value={freq} onChange={(ev) => setFreq(ev.target.value as "mensal" | "unica")} className={inputClasses}>
            <option value="mensal">Todo mês (documentos do mês anterior)</option>
            <option value="unica">Uma vez só</option>
          </select>
        </Field>
        <Field label="Cliente envia até o dia" htmlFor="diaVencimento" dica={freq === "unica" ? "Do mês em que a cobrança é gerada" : "Do mês seguinte à competência"}>
          <Input id="diaVencimento" name="diaVencimento" type="number" min={1} max={31} defaultValue={matriz?.diaVencimento ?? 10} />
        </Field>
        <Field label="Lembrar quantos dias antes" htmlFor="lembrarDiasAntes" dica="E-mail automático com o link de envio">
          <Input id="lembrarDiasAntes" name="lembrarDiasAntes" type="number" min={0} max={30} defaultValue={matriz?.lembrarDiasAntes ?? 3} />
        </Field>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Documentos pedidos</h2>
        {e.itens && <p className="text-sm text-danger">{e.itens}</p>}
        <ol className="space-y-2">
          {itens.map((it, i) => (
            <li key={it.chave} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="i_id" value={it.id ?? ""} />
              <span className="pb-2 text-sm tabular-nums">{i + 1}.</span>
              <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
                Documento
                <input name="i_nome" value={it.nome} onChange={(ev) => mudar(i, "nome", ev.target.value)} required className={inputClasses} placeholder="Ex.: Extrato bancário" />
              </label>
              <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
                Orientação ao cliente
                <input name="i_desc" value={it.descricao} onChange={(ev) => mudar(i, "descricao", ev.target.value)} className={inputClasses} placeholder="Ex.: todas as contas, em PDF ou OFX" />
              </label>
              <Button type="button" variante="ghost" tamanho="sm" disabled={itens.length === 1} onClick={() => setItens((xs) => xs.filter((_, j) => j !== i))} aria-label="Remover documento"><Trash2 className="size-3" aria-hidden /></Button>
            </li>
          ))}
        </ol>
        <Button type="button" variante="secondary" onClick={() => setItens((xs) => [...xs, novo()])}><Plus className="size-4" aria-hidden /> Adicionar documento</Button>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Empresas que recebem esta cobrança</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" value={filtro} onChange={(ev) => setFiltro(ev.target.value)} placeholder="Filtrar empresas" aria-label="Filtrar empresas" className={`${inputClasses} max-w-sm`} />
          <Button type="button" variante="ghost" tamanho="sm" onClick={() => marcar(true)}>Marcar visíveis</Button>
          <Button type="button" variante="ghost" tamanho="sm" onClick={() => marcar(false)}>Desmarcar visíveis</Button>
        </div>
        <ul className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
          {empresas.map((x) => (
            <li key={x.id} hidden={Boolean(termo) && !x.nome.toLowerCase().includes(termo) && !String(x.codigo ?? "").includes(termo)}>
              <label className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-surface-hover">
                <input type="checkbox" name="empresas" value={x.id} defaultChecked={empresaIds.includes(x.id)} /> {x.nome}
                {x.codigo ? <span className="text-xs text-text-muted">[{x.codigo}]</span> : null}
              </label>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex items-center gap-3">
        <Button type="submit" variante="primary" carregando={pend}>Salvar matriz</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}
