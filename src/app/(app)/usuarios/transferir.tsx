"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { transferirResponsabilidades } from "./actions";

export function TransferirForm({ usuarios }: { usuarios: { id: number; nome: string }[] }) {
  const [estado, acao, salvando] = useActionState(transferirResponsabilidades, null);
  return (
    <form action={acao} className="grid items-end gap-3 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-[1fr_1fr_auto]">
      <h2 className="text-sm font-semibold md:col-span-3">Transferir responsabilidades</h2>
      <p className="text-xs text-text-muted md:col-span-3">Passa as empresas, os departamentos e as demandas pendentes de uma pessoa para outra (ex.: desligamento ou férias).</p>
      <Field label="De" htmlFor="de">
        <Select id="de" name="de" required defaultValue="">
          <option value="" disabled>Escolha…</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
      </Field>
      <Field label="Para" htmlFor="para">
        <Select id="para" name="para" required defaultValue="">
          <option value="" disabled>Escolha…</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
      </Field>
      <Button type="submit" variante="secondary" carregando={salvando}>Transferir</Button>
      {estado?.msg && <p role={estado.ok ? "status" : "alert"} className={`text-sm md:col-span-3 ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</p>}
    </form>
  );
}
