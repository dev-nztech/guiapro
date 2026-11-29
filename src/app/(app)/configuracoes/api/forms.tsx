"use client";
import { useActionState, useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { criarToken, revogarToken, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

export function NovoToken() {
  const [estado, acao, pend] = useActionState(criarToken, null);
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="space-y-3">
      <form action={acao} className="flex flex-wrap items-end gap-3">
        <Field label="Nome" htmlFor="tk-nome" dica="Para saber quem usa este token"><Input id="tk-nome" name="nome" required className="w-64" /></Field>
        <Field label="Permissão" htmlFor="tk-escopo">
          <Select id="tk-escopo" name="escopo" defaultValue="leitura">
            <option value="leitura">Só leitura</option>
            <option value="escrita">Leitura e baixa de demandas</option>
          </Select>
        </Field>
        <Button type="submit" carregando={pend}>Gerar token</Button>
        <Msg e={estado} />
      </form>
      {estado?.token && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-status-pendente-bg p-3 text-sm text-status-pendente-fg">
          <code className="break-all font-mono">{estado.token}</code>
          <Button type="button" variante="secondary" tamanho="sm" onClick={() => navigator.clipboard.writeText(estado.token!).then(() => setCopiado(true))}>
            <Copy className="size-3" aria-hidden /> {copiado ? "Copiado" : "Copiar"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function Revogar({ id }: { id: number }) {
  const [estado, acao, pend] = useActionState(revogarToken, null);
  return (
    <form action={acao}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="danger" tamanho="sm" carregando={pend}>Revogar</Button>
      <Msg e={estado} />
    </form>
  );
}
