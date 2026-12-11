"use client";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { inputClasses } from "@/components/ui/field";
import { loteProcessos } from "./actions";

const seletor = 'input[type="checkbox"][name="ids"][form="lote-proc"]';

export function MarcarTodosProc() {
  return (
    <input
      type="checkbox"
      className="caixa"
      aria-label="Selecionar todos os processos da página"
      onChange={(ev) => {
        document.querySelectorAll<HTMLInputElement>(seletor).forEach((c) => (c.checked = ev.target.checked));
        document.dispatchEvent(new Event("lote-mudou"));
      }}
    />
  );
}

export function LoteProcessos({ podeExcluir, usuarios }: { podeExcluir: boolean; usuarios: { id: number; nome: string }[] }) {
  const [estado, acao, salvando] = useActionState(loteProcessos, null);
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
    <form
      id="lote-proc"
      action={acao}
      onSubmit={(e) => {
        if (tipo === "excluir")
          confirmarEnvio(e, { titulo: "Excluir processos", mensagem: `Excluir ${qtd} processo(s) com passos, histórico e arquivos? Não dá para desfazer.`, confirmar: `Excluir ${qtd}`, perigo: true });
      }}
      className="flex flex-wrap items-center gap-3 rounded-lg bg-surface px-4 py-3 text-sm shadow-sm"
    >
      <span className="text-text-muted">{qtd ? `${qtd} selecionado(s)` : "Marque os processos para agir em lote"}</span>
      {qtd > 0 && (
        <>
          <select name="acao" value={tipo} onChange={(e) => setTipo(e.target.value)} className={`${inputClasses} w-56`} aria-label="O que fazer" required>
            <option value="">O que fazer?</option>
            <option value="gestor">Transferir gestor</option>
            <option value="suspenso">Suspender</option>
            <option value="em_andamento">Voltar para em andamento</option>
            <option value="concluido">Marcar como concluído</option>
            <option value="desistencia">Marcar desistência</option>
            {podeExcluir && <option value="excluir">Excluir</option>}
          </select>
          {tipo === "gestor" && (
            <select name="gestorId" className={`${inputClasses} w-56`} aria-label="Novo gestor" defaultValue="">
              <option value="">Sem gestor</option>
              {usuarios.map((u) => (
                <option key={u.id} value={u.id}>{u.nome}</option>
              ))}
            </select>
          )}
          {tipo && (
            <Button type="submit" tamanho="sm" variante={tipo === "excluir" ? "danger" : "primary"} carregando={salvando}>
              Aplicar em {qtd}
            </Button>
          )}
        </>
      )}
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={estado.ok ? "text-success" : "text-danger"}>{estado.msg}</span>}
    </form>
  );
}
