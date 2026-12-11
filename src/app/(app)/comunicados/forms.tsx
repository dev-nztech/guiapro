"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { confirmarClique, confirmarEnvio } from "@/components/ui/confirmacao";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import { salvarComunicado, salvarEvento, type Estado } from "./actions";

type Empresa = { id: number; nome: string };
export type Comunicado = { id: number; titulo: string; texto: string; destino: "todas" | "selecionadas"; fixado: boolean; publicarEm: string; expiraEm: string | null; empresasIds: number[] };

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

export function ComunicadoForm({ c, empresas, hoje }: { c?: Comunicado; empresas: Empresa[]; hoje: string }) {
  const [estado, acao, pend] = useActionState(salvarComunicado, null);
  const [destino, setDestino] = useState(c?.destino ?? "todas");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && !c) { ref.current?.reset(); setDestino("todas"); }
  }, [estado, c]);
  const pre = c ? `c${c.id}` : "cnovo";
  return (
    <form ref={ref} action={acao} className="space-y-3">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input type="hidden" name="excluir" defaultValue="" />
      <Field label="Título" htmlFor={`${pre}_t`}><Input id={`${pre}_t`} name="titulo" defaultValue={c?.titulo} required /></Field>
      <Field label="Texto" htmlFor={`${pre}_x`}><Textarea id={`${pre}_x`} name="texto" rows={4} defaultValue={c?.texto} required /></Field>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Publicar em" htmlFor={`${pre}_p`}><Input id={`${pre}_p`} name="publicarEm" type="date" defaultValue={c?.publicarEm ?? hoje} required /></Field>
        <Field label="Sai do portal em" htmlFor={`${pre}_e`} dica="Vazio = fica até ser excluído"><Input id={`${pre}_e`} name="expiraEm" type="date" defaultValue={c?.expiraEm ?? ""} /></Field>
        <Field label="Para quem" htmlFor={`${pre}_d`}>
          <select id={`${pre}_d`} name="destino" value={destino} onChange={(e) => setDestino(e.target.value as "todas" | "selecionadas")} className={inputClasses}>
            <option value="todas">Todas as empresas</option>
            <option value="selecionadas">Só as empresas escolhidas</option>
          </select>
        </Field>
      </div>
      {destino === "selecionadas" && (
        <Field label="Empresas (Ctrl+clique para escolher várias)" htmlFor={`${pre}_m`}>
          <select id={`${pre}_m`} name="empresas" multiple size={Math.min(8, Math.max(3, empresas.length))} defaultValue={(c?.empresasIds ?? []).map(String)} className={`${inputClasses} h-auto py-1`}>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </Field>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="fixado" defaultChecked={c?.fixado} /> Fixar no topo</label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variante={c ? "secondary" : "primary"} carregando={pend} onClick={(e) => { (e.currentTarget.form!.elements.namedItem("excluir") as HTMLInputElement).value = ""; }}>{c ? "Salvar" : "Publicar"}</Button>
        {c && (
          <Button type="submit" variante="ghost" formNoValidate onClick={(e) => { const f = e.currentTarget.form!; confirmarClique(e, { mensagem: "Excluir este comunicado do portal?", confirmar: "Excluir", perigo: true }, () => { (f.elements.namedItem("excluir") as HTMLInputElement).value = "1"; }); }}>Excluir</Button>
        )}
        <Msg e={estado} />
      </div>
    </form>
  );
}

export function EventoForm({ empresas }: { empresas: Empresa[] }) {
  const [estado, acao, pend] = useActionState(salvarEvento, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={acao} className="grid gap-3 md:grid-cols-4">
      <Field label="Data" htmlFor="ev_d"><Input id="ev_d" name="data" type="date" required /></Field>
      <div className="md:col-span-2"><Field label="Evento" htmlFor="ev_t"><Input id="ev_t" name="titulo" required placeholder="Ex.: Prazo para enviar o extrato bancário" /></Field></div>
      <Field label="Empresa" htmlFor="ev_e">
        <select id="ev_e" name="empresaId" className={inputClasses}>
          <option value="">Todas</option>
          {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
      </Field>
      <div className="md:col-span-3"><Field label="Detalhe (opcional)" htmlFor="ev_x"><Input id="ev_x" name="descricao" /></Field></div>
      <div className="flex items-end gap-2"><Button type="submit" carregando={pend}>Incluir</Button><Msg e={estado} /></div>
    </form>
  );
}

export function ExcluirEvento({ id }: { id: number }) {
  const [estado, acao, pend] = useActionState(salvarEvento, null);
  return (
    <form action={acao} onSubmit={(e) => confirmarEnvio(e, { mensagem: "Excluir este evento?", confirmar: "Excluir", perigo: true })} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="ghost" tamanho="sm" carregando={pend}>Excluir</Button>
      <Msg e={estado} />
    </form>
  );
}
