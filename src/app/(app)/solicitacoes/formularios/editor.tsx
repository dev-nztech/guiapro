"use client";
import { useActionState, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import { TIPOS_CAMPO, type Campo, type TipoCampo } from "@/lib/formularios";
import { salvarFormulario } from "./actions";

type F = { id?: number; nome: string; descricao: string | null; departamentoId: number | null; campos: Campo[]; ativo: boolean };
type C = Campo & { k: number; opcoesTxt: string };
let seq = 0;

export function EditorFormulario({ f, departamentos }: { f?: F; departamentos: { id: number; nome: string }[] }) {
  const [estado, acao, pend] = useActionState(salvarFormulario, null);
  const novo = (): C => ({ k: ++seq, rotulo: "", tipo: "texto", obrigatorio: false, opcoesTxt: "" });
  const [campos, setCampos] = useState<C[]>(f?.campos.length ? f.campos.map((c) => ({ ...c, k: ++seq, opcoesTxt: (c.opcoes ?? []).join("\n") })) : [novo()]);
  useEffect(() => { if (estado?.ok && !f) setCampos([novo()]); }, [estado, f]);
  const mudar = (i: number, v: Partial<C>) => setCampos((cs) => cs.map((c, j) => (j === i ? { ...c, ...v } : c)));
  const mover = (i: number, d: number) => setCampos((cs) => { const n = [...cs]; const a = i + d; if (a < 0 || a >= n.length) return cs; [n[i], n[a]] = [n[a], n[i]]; return n; });
  const json = JSON.stringify(campos.map(({ rotulo, tipo, obrigatorio, opcoesTxt }) => ({ rotulo, tipo, obrigatorio, opcoes: tipo === "opcoes" ? opcoesTxt.split("\n") : undefined })));
  const sufixo = f?.id ?? "novo";
  return (
    <form action={acao} className="space-y-3">
      {f?.id && <input type="hidden" name="id" value={f.id} />}
      <input type="hidden" name="campos" value={json} />
      <input type="hidden" name="excluir" value="0" />
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Nome do formulário" htmlFor={`fn-${sufixo}`}><Input id={`fn-${sufixo}`} name="nome" defaultValue={f?.nome ?? ""} required placeholder="Ex.: Admissão de funcionário" /></Field>
        <Field label="Setor que recebe" htmlFor={`fd-${sufixo}`}>
          <select id={`fd-${sufixo}`} name="departamentoId" defaultValue={f?.departamentoId ?? ""} className={inputClasses}>
            <option value="">—</option>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={f?.ativo ?? true} /> Disponível no portal</label>
        <div className="md:col-span-3"><Field label="Instruções para o cliente" htmlFor={`fi-${sufixo}`}><Textarea id={`fi-${sufixo}`} name="descricao" rows={2} defaultValue={f?.descricao ?? ""} /></Field></div>
      </div>
      <ol className="space-y-2">
        {campos.map((c, i) => (
          <li key={c.k} className="flex flex-wrap items-start gap-2 rounded-md border border-border p-2">
            <span className="pt-2 text-xs font-semibold">{i + 1}.</span>
            <input value={c.rotulo} onChange={(e) => mudar(i, { rotulo: e.target.value })} placeholder="Pergunta (ex.: Nome completo)" aria-label={`Rótulo do campo ${i + 1}`} className={`${inputClasses} min-w-56 flex-1`} />
            <select value={c.tipo} onChange={(e) => mudar(i, { tipo: e.target.value as TipoCampo })} aria-label={`Tipo do campo ${i + 1}`} className={`${inputClasses} w-40`}>
              {Object.entries(TIPOS_CAMPO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
            <label className="flex items-center gap-1 pt-2 text-xs"><input type="checkbox" checked={c.obrigatorio} onChange={(e) => mudar(i, { obrigatorio: e.target.checked })} /> obrigatório</label>
            <Button type="button" variante="ghost" tamanho="sm" onClick={() => mover(i, -1)} aria-label="Subir"><ArrowUp className="size-3" aria-hidden /></Button>
            <Button type="button" variante="ghost" tamanho="sm" onClick={() => mover(i, 1)} aria-label="Descer"><ArrowDown className="size-3" aria-hidden /></Button>
            <Button type="button" variante="ghost" tamanho="sm" onClick={() => setCampos((cs) => cs.filter((_, j) => j !== i))} disabled={campos.length === 1} aria-label="Remover campo"><Trash2 className="size-3" aria-hidden /></Button>
            {c.tipo === "opcoes" && <textarea value={c.opcoesTxt} onChange={(e) => mudar(i, { opcoesTxt: e.target.value })} rows={3} placeholder="Uma opção por linha" aria-label={`Opções do campo ${i + 1}`} className={`${inputClasses} ml-6 h-auto w-full py-1 text-xs`} />}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variante="secondary" tamanho="sm" onClick={() => setCampos((cs) => [...cs, novo()])}><Plus className="size-3" aria-hidden /> Campo</Button>
        <Button type="submit" variante="primary" carregando={pend}>Salvar formulário</Button>
        {f?.id && <Button type="submit" variante="ghost" onClick={(e) => { (e.currentTarget.form!.elements.namedItem("excluir") as HTMLInputElement).value = "1"; }}>Excluir</Button>}
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}
