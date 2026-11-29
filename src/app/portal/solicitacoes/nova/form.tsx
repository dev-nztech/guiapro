"use client";
import { useActionState, useEffect, useState } from "react";
import type { Campo } from "@/lib/formularios";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import { novaSolicitacaoPortal } from "../../actions";

type Formulario = { id: number; nome: string; descricao: string | null; campos: Campo[] };

function CampoForm({ c, i, erro }: { c: Campo; i: number; erro?: string }) {
  const id = `campo_${i}`;
  const rotulo = `${c.rotulo}${c.obrigatorio ? " *" : ""}`;
  const comum = { id, name: id, required: c.obrigatorio };
  return (
    <Field label={rotulo} htmlFor={id} erro={erro}>
      {c.tipo === "texto_longo" ? <Textarea {...comum} rows={4} />
        : c.tipo === "opcoes" ? <select {...comum} defaultValue="" className={inputClasses}><option value="" disabled={c.obrigatorio}>Escolha…</option>{c.opcoes?.map((o) => <option key={o}>{o}</option>)}</select>
        : c.tipo === "sim_nao" ? <select {...comum} defaultValue="" className={inputClasses}><option value="" disabled={c.obrigatorio}>Escolha…</option><option>Sim</option><option>Não</option></select>
        : <Input {...comum} type={c.tipo === "data" ? "date" : "text"} inputMode={c.tipo === "numero" ? "decimal" : undefined} />}
    </Field>
  );
}

export function NovaSolicitacaoPortalForm({ departamentos, formularios = [] }: { departamentos: { id: number; nome: string }[]; formularios?: Formulario[] }) {
  const [formId, setFormId] = useState(0);
  const f = formularios.find((x) => x.id === formId);
  const [estado, acao, pend] = useActionState(novaSolicitacaoPortal, null);
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/portal/solicitacoes/${estado.id}`);
  }, [estado, router]);
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
      {estado?.msg && !estado.ok && <p role="alert" className="text-sm text-danger">{estado.msg}</p>}
      {formularios.length > 0 && (
        <Field label="Tipo de pedido" htmlFor="formularioId">
          <select id="formularioId" name="formularioId" value={formId} onChange={(ev) => setFormId(Number(ev.target.value))} className={inputClasses}>
            <option value={0}>Mensagem livre</option>
            {formularios.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </Field>
      )}
      {f?.descricao && <p className="rounded-md bg-surface-alt p-3 text-sm">{f.descricao}</p>}
      <Field label={f ? "Assunto (opcional)" : "Assunto"} htmlFor="assunto" erro={e.assunto}>
        <Input id="assunto" name="assunto" required={!f} maxLength={200} placeholder={f ? f.nome : "Ex.: Segunda via do DAS de outubro"} />
      </Field>
      {f && <div className="space-y-3 rounded-md border border-border p-3">{f.campos.map((c, i) => <CampoForm key={`${f.id}-${i}`} c={c} i={i} erro={e[`campo_${i}`]} />)}</div>}
      {!f && <Field label="Setor" htmlFor="departamentoId">
        <select id="departamentoId" name="departamentoId" defaultValue="" className={inputClasses}>
          <option value="">Não sei / outro</option>
          {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </select>
      </Field>}
      <Field label={f ? "Observações (opcional)" : "Mensagem"} htmlFor="texto" erro={e.texto}>
        <Textarea id="texto" name="texto" rows={f ? 3 : 6} required={!f} />
      </Field>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        Arquivos (até 5, de até 30 MB)
        <input type="file" name="arquivos" multiple className="text-sm font-normal" />
      </label>
      <Button type="submit" carregando={pend}>Enviar</Button>
    </form>
  );
}
