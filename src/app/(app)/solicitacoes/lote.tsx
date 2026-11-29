"use client";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { loteSolicitacoes } from "./actions";

const seletor = 'input[type="checkbox"][name="ids"][form="lote-sol"]';

export function MarcarTodasSol() {
  return (
    <input
      type="checkbox"
      className="caixa"
      aria-label="Selecionar todas as solicitações da página"
      onChange={(ev) => {
        document.querySelectorAll<HTMLInputElement>(seletor).forEach((c) => (c.checked = ev.target.checked));
        document.dispatchEvent(new Event("lote-mudou"));
      }}
    />
  );
}

export function LoteSolicitacoes({ usuarios }: { usuarios: { id: number; nome: string }[] }) {
  const [estado, acao, pend] = useActionState(loteSolicitacoes, null);
  const [qtd, setQtd] = useState(0);
  const [tipo, setTipo] = useState("");
  useEffect(() => {
    const contar = () => setQtd(document.querySelectorAll(`${seletor}:checked`).length);
    document.addEventListener("change", contar);
    document.addEventListener("lote-mudou", contar);
    contar();
    return () => {
      document.removeEventListener("change", contar);
      document.removeEventListener("lote-mudou", contar);
    };
  }, []);
  useEffect(() => {
    if (estado?.ok) setQtd(0);
  }, [estado]);
  return (
    <form id="lote-sol" action={acao} className="flex flex-wrap items-center gap-3 rounded-lg bg-surface px-4 py-3 text-sm shadow-sm">
      <span className="text-text-muted">{qtd ? `${qtd} selecionada(s)` : "Marque as solicitações para agir em lote"}</span>
      {qtd > 0 && (
        <>
          <select name="acao" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="O que fazer" required className={`${inputClasses} w-56`}>
            <option value="">O que fazer?</option>
            <option value="finalizar">Finalizar</option>
            <option value="responsavel">Trocar responsável</option>
            <option value="lidas">Marcar como lidas</option>
          </select>
          {tipo === "responsavel" && (
            <select name="responsavelId" aria-label="Novo responsável" defaultValue="" className={`${inputClasses} w-56`}>
              <option value="">Sem responsável</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          )}
          {tipo && <Button type="submit" tamanho="sm" carregando={pend}>Aplicar em {qtd}</Button>}
        </>
      )}
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={estado.ok ? "text-success" : "text-danger"}>{estado.msg}</span>}
    </form>
  );
}
