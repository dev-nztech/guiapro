"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import { criarSolicitacao } from "../actions";

interface Props {
  empresas: { id: number; nome: string; codigo: number | null }[];
  departamentos: { id: number; nome: string }[];
  usuarios: { id: number; nome: string }[];
  empresaInicial?: number;
}

export function NovaSolicitacaoForm({ empresas, departamentos, usuarios, empresaInicial }: Props) {
  const [estado, acao, pend] = useActionState(criarSolicitacao, null);
  const [comCliente, setComCliente] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/solicitacoes/${estado.id}`);
  }, [estado, router]);
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-2">
      {estado?.msg && !estado.ok && <p role="alert" className="text-sm text-danger md:col-span-2">{estado.msg}</p>}
      <fieldset className="flex flex-wrap gap-4 text-sm md:col-span-2">
        <legend className="mb-1 text-xs font-semibold">Tipo</legend>
        <label className="flex items-center gap-2"><input type="radio" name="tipo" checked={!comCliente} onChange={() => setComCliente(false)} /> Interna (entre a equipe)</label>
        <label className="flex items-center gap-2"><input type="radio" name="tipo" checked={comCliente} onChange={() => setComCliente(true)} /> Com o cliente (aparece no portal)</label>
        {comCliente && <input type="hidden" name="comCliente" value="on" />}
      </fieldset>
      <div className="md:col-span-2">
        <Field label="Assunto" htmlFor="assunto" erro={e.assunto}>
          <Input id="assunto" name="assunto" required maxLength={200} placeholder={comCliente ? "Ex.: Enviar extratos de outubro" : "Ex.: Conferir folha da filial"} />
        </Field>
      </div>
      <Field label={comCliente ? "Empresa" : "Empresa (opcional)"} htmlFor="empresaId" erro={e.empresaId}>
        <select id="empresaId" name="empresaId" defaultValue={empresaInicial ?? ""} required={comCliente} className={inputClasses}>
          <option value="">—</option>
          {empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.codigo ? ` [${x.codigo}]` : ""}</option>)}
        </select>
      </Field>
      <Field label="Departamento" htmlFor="departamentoId">
        <select id="departamentoId" name="departamentoId" defaultValue="" className={inputClasses}>
          <option value="">—</option>
          {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </select>
      </Field>
      <Field label="Responsável" htmlFor="responsavelId" dica="Vazio = responsável da empresa no departamento (ou você)">
        <select id="responsavelId" name="responsavelId" defaultValue="" className={inputClasses}>
          <option value="">Automático</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      </Field>
      <Field label="Prazo" htmlFor="prazo" erro={e.prazo}>
        <Input id="prazo" name="prazo" type="date" />
      </Field>
      <div className="md:col-span-2">
        <Field label="Mensagem" htmlFor="texto" erro={e.texto}>
          <Textarea id="texto" name="texto" rows={5} required />
        </Field>
      </div>
      <label className="flex flex-col gap-1 text-xs font-semibold md:col-span-2">
        Arquivos (até 5)
        <input type="file" name="arquivos" multiple className="text-sm font-normal" />
      </label>
      {comCliente && (
        <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" name="avisar" defaultChecked /> Avisar o cliente por e-mail</label>
      )}
      <div className="md:col-span-2"><Button type="submit" carregando={pend}>Abrir solicitação</Button></div>
    </form>
  );
}
