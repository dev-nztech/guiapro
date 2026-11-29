"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClasses } from "@/components/ui/field";
import { criarAvulsa } from "../actions";

interface Props {
  empresas: { id: number; nome: string; codigo: number | null }[];
  obrigacoes: { id: number; nome: string }[];
  usuarios: { id: number; nome: string }[];
  mesAtual: string;
}

export function AvulsaForm({ empresas, obrigacoes, usuarios, mesAtual }: Props) {
  const [estado, acao, salvando] = useActionState(criarAvulsa, null);
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/entregas/${estado.id}`);
  }, [estado, router]);
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-2">
      {estado?.msg && !estado.ok && <p role="alert" className="text-sm text-danger md:col-span-2">{estado.msg}</p>}
      <div className="md:col-span-2">
        <Field label="Empresa" htmlFor="empresaId" erro={e.empresaId}>
          <select id="empresaId" name="empresaId" required className={inputClasses} defaultValue="">
            <option value="" disabled>Escolha…</option>
            {empresas.map((x) => (
              <option key={x.id} value={x.id}>{x.nome}{x.codigo ? ` [${x.codigo}]` : ""}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="md:col-span-2">
        <Field label="Obrigação" htmlFor="obrigacaoId" erro={e.obrigacaoId}>
          <select id="obrigacaoId" name="obrigacaoId" required className={inputClasses} defaultValue="">
            <option value="" disabled>Escolha…</option>
            {obrigacoes.map((x) => (
              <option key={x.id} value={x.id}>{x.nome}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Competência" htmlFor="competencia" erro={e.competencia}>
        <Input id="competencia" name="competencia" type="month" defaultValue={mesAtual} required />
      </Field>
      <Field label="Responsável" htmlFor="responsavelId" dica="Vazio = o responsável da empresa no departamento">
        <select id="responsavelId" name="responsavelId" className={inputClasses} defaultValue="">
          <option value="">Automático</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>{u.nome}</option>
          ))}
        </select>
      </Field>
      <Field label="Prazo legal" htmlFor="prazoLegal" erro={e.prazoLegal}>
        <Input id="prazoLegal" name="prazoLegal" type="date" required />
      </Field>
      <Field label="Prazo técnico" htmlFor="prazoTecnico" erro={e.prazoTecnico} dica="Vazio = igual ao prazo legal">
        <Input id="prazoTecnico" name="prazoTecnico" type="date" />
      </Field>
      <div className="md:col-span-2">
        <Button type="submit" carregando={salvando}>Criar demanda</Button>
      </div>
    </form>
  );
}
