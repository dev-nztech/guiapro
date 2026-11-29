"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { adicionarFeriado, importarNacionais, removerFeriado } from "./actions";

export function NovoFeriado() {
  const [estado, acao, salvando] = useActionState(adicionarFeriado, null);
  const [abr, setAbr] = useState("municipal");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  const e = estado?.erros ?? {};
  return (
    <form ref={ref} action={acao} className="grid items-end gap-3 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-6">
      <Field label="Data" htmlFor="data" erro={e.data}><Input id="data" name="data" type="date" required /></Field>
      <Field label="Abrangência" htmlFor="abrangencia">
        <Select id="abrangencia" name="abrangencia" value={abr} onChange={(ev) => setAbr(ev.target.value)}>
          <option value="municipal">Municipal</option>
          <option value="estadual">Estadual</option>
          <option value="nacional">Nacional</option>
        </Select>
      </Field>
      {abr !== "nacional" && (
        <Field label="UF" htmlFor="uf" erro={e.uf}><Input id="uf" name="uf" maxLength={2} /></Field>
      )}
      {abr === "municipal" && (
        <Field label="Código IBGE do município" htmlFor="municipioIbge" erro={e.municipioIbge}>
          <Input id="municipioIbge" name="municipioIbge" inputMode="numeric" maxLength={7} />
        </Field>
      )}
      <Field label="Descrição" htmlFor="descricao" erro={e.descricao}><Input id="descricao" name="descricao" required /></Field>
      <Button type="submit" variante="secondary" carregando={salvando}>Incluir</Button>
      {estado?.msg && <p role={estado.ok ? "status" : "alert"} className={`text-sm md:col-span-6 ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</p>}
    </form>
  );
}

export function ImportarNacionais({ ano }: { ano: number }) {
  const [pendente, iniciar] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {msg && <span role="status" className="text-xs text-text-muted">{msg}</span>}
      <Button variante="secondary" carregando={pendente} onClick={() => iniciar(async () => setMsg((await importarNacionais(ano))?.msg ?? null))}>
        <Download className="size-4" aria-hidden /> Importar nacionais de {ano}
      </Button>
    </div>
  );
}

export function RemoverFeriado({ id, descricao }: { id: number; descricao: string }) {
  const [pendente, iniciar] = useTransition();
  return (
    <button
      type="button"
      className="grid size-7 place-items-center rounded-md text-text-muted hover:text-danger"
      aria-label={`Remover ${descricao}`}
      disabled={pendente}
      onClick={() => iniciar(() => removerFeriado(id))}
    >
      <Trash2 className="size-4" aria-hidden />
    </button>
  );
}
