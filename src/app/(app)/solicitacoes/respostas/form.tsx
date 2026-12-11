"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { confirmarClique } from "@/components/ui/confirmacao";
import { Field, Input, Textarea } from "@/components/ui/field";
import { salvarRespostaPadrao } from "../actions";

export function RespostaForm({ resposta }: { resposta?: { id: number; titulo: string; texto: string } }) {
  const [estado, acao, pend] = useActionState(salvarRespostaPadrao, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && !resposta) ref.current?.reset();
  }, [estado, resposta]);
  const pre = resposta ? `r${resposta.id}` : "rnova";
  return (
    <form ref={ref} action={acao} className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
      {resposta && <input type="hidden" name="id" value={resposta.id} />}
      <input type="hidden" name="excluir" defaultValue="" />
      <Field label={resposta ? "Título" : "Nova resposta — título"} htmlFor={`${pre}_t`}>
        <Input id={`${pre}_t`} name="titulo" defaultValue={resposta?.titulo} required />
      </Field>
      <Field label="Texto" htmlFor={`${pre}_x`}>
        <Textarea id={`${pre}_x`} name="texto" rows={4} defaultValue={resposta?.texto} required />
      </Field>
      <div className="flex items-center gap-2">
        <Button type="submit" variante={resposta ? "secondary" : "primary"} carregando={pend} onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("excluir")) as HTMLInputElement).value = ""; }}>{resposta ? "Salvar" : "Incluir"}</Button>
        {resposta && (
          <Button type="submit" variante="ghost" formNoValidate onClick={(e) => { const f = e.currentTarget.form!; confirmarClique(e, { mensagem: "Excluir esta resposta padrão?", confirmar: "Excluir", perigo: true }, () => { ((f.elements.namedItem("excluir")) as HTMLInputElement).value = "1"; }); }}>
            Excluir
          </Button>
        )}
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}
