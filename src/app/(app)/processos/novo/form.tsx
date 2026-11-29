"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import { iniciar } from "../actions";

interface Props {
  empresas: { id: number; nome: string; codigo: number | null }[];
  modelos: { id: number; nome: string; dias: number; passos: number }[];
  usuarios: { id: number; nome: string }[];
  hoje: string;
  meuId: number;
  empresaInicial?: number;
}

export function NovoProcessoForm({ empresas, modelos, usuarios, hoje, meuId, empresaInicial }: Props) {
  const [estado, acao, salvando] = useActionState(iniciar, null);
  const [modeloId, setModeloId] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/processos/${estado.id}`);
  }, [estado, router]);
  const e = estado?.erros ?? {};
  const modelo = modelos.find((m) => String(m.id) === modeloId);
  return (
    <form action={acao} className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-2">
      {estado?.msg && !estado.ok && <p role="alert" className="text-sm text-danger md:col-span-2">{estado.msg}</p>}
      <div className="md:col-span-2">
        <Field label="Empresa" htmlFor="empresaId" erro={e.empresaId}>
          <select id="empresaId" name="empresaId" required defaultValue={empresaInicial ?? ""} className={inputClasses}>
            <option value="" disabled>Escolha…</option>
            {empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.codigo ? ` [${x.codigo}]` : ""}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Modelo" htmlFor="modeloId" dica={modelo ? `${modelo.passos} passo(s), previsão de ${modelo.dias} dia(s)` : "Sem modelo: processo em branco, você inclui os passos"}>
        <select id="modeloId" name="modeloId" value={modeloId} onChange={(ev) => setModeloId(ev.target.value)} className={inputClasses}>
          <option value="">Sem modelo</option>
          {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
      </Field>
      <Field label="Nome do processo" htmlFor="nome" erro={e.nome} dica={modelo ? "Vazio = nome do modelo" : undefined}>
        <Input id="nome" name="nome" placeholder={modelo?.nome ?? "Ex.: Alteração contratual"} required={!modelo} />
      </Field>
      <Field label="Gestor" htmlFor="gestorId">
        <select id="gestorId" name="gestorId" defaultValue={meuId} className={inputClasses}>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      </Field>
      <Field label="Início" htmlFor="inicio" erro={e.inicio}>
        <Input id="inicio" name="inicio" type="date" defaultValue={hoje} required />
      </Field>
      <Field label="Previsão de conclusão" htmlFor="previsao" erro={e.previsao} dica="Vazio = início + dias previstos do modelo (30 sem modelo)">
        <Input id="previsao" name="previsao" type="date" />
      </Field>
      <div className="md:col-span-2">
        <Field label="Observações" htmlFor="observacoes">
          <Textarea id="observacoes" name="observacoes" rows={3} />
        </Field>
      </div>
      <div className="md:col-span-2">
        <Button type="submit" carregando={salvando}>Iniciar processo</Button>
      </div>
    </form>
  );
}
