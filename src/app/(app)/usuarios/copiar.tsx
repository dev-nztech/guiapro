"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { copiarPermissoes } from "./actions";

export function CopiarPermissoes({ para, usuarios }: { para: number; usuarios: { id: number; nome: string }[] }) {
  const [estado, acao, pend] = useActionState(copiarPermissoes, null);
  return (
    <form action={acao} className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-5 shadow-sm">
      <input type="hidden" name="para" value={para} />
      <Field label="Replicar permissões de outro usuário" htmlFor="de" dica="Copia tipo, permissões, dispensa, filtros forçados e horário">
        <Select id="de" name="de" required defaultValue="">
          <option value="" disabled>Escolha…</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
      </Field>
      <Button type="submit" variante="secondary" carregando={pend}>Copiar</Button>
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}{estado.ok ? " Recarregue para ver." : ""}</span>}
    </form>
  );
}
