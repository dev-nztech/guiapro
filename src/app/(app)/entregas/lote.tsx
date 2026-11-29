"use client";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { acaoEmLote, type Resultado } from "./actions";

const seletor = 'input[type="checkbox"][name="ids"][form="lote"]';

/** Checkbox do cabeçalho: marca/desmarca todas as linhas visíveis. */
export function MarcarTodas() {
  return (
    <input
      type="checkbox"
      className="caixa"
      aria-label="Selecionar todas as demandas em aberto da página"
      onChange={(ev) => {
        document.querySelectorAll<HTMLInputElement>(seletor).forEach((c) => (c.checked = ev.target.checked));
        document.dispatchEvent(new Event("lote-mudou"));
      }}
    />
  );
}

interface Props {
  podeDispensar: boolean;
  podeAlterar: boolean;
  usuarios: { id: number; nome: string }[];
}

export function LoteForm({ podeDispensar, podeAlterar, usuarios }: Props) {
  const [estado, acao, salvando] = useActionState(async (_: Resultado | null, f: FormData) => acaoEmLote(f), null);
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

  const rotulo: Record<string, string> = {
    dispensar: `Dispensar ${qtd}`,
    justificar: `Justificar ${qtd}`,
    prazo: `Alterar prazos de ${qtd}`,
    responsavel: `Trocar responsável de ${qtd}`,
  };

  return (
    <form id="lote" action={acao} className="flex flex-wrap items-center gap-3 rounded-lg bg-surface px-4 py-3 text-sm shadow-sm">
      <span className="text-text-muted">{qtd ? `${qtd} selecionada(s)` : "Marque as demandas para agir em lote"}</span>
      {qtd > 0 && (
        <>
          <select name="acao" value={tipo} onChange={(e) => setTipo(e.target.value)} className={`${inputClasses} w-56`} aria-label="O que fazer com as selecionadas" required>
            <option value="">O que fazer?</option>
            <option value="justificar">Justificar atraso</option>
            {podeDispensar && <option value="dispensar">Dispensar</option>}
            {podeAlterar && <option value="prazo">Alterar prazos</option>}
            {podeAlterar && <option value="responsavel">Trocar responsável</option>}
          </select>

          {(tipo === "dispensar" || tipo === "justificar") && (
            <input
              name="justificativa"
              aria-label="Justificativa"
              placeholder={tipo === "justificar" ? "Motivo do atraso (obrigatório)" : "Justificativa (opcional)"}
              required={tipo === "justificar"}
              className={`${inputClasses} max-w-sm`}
            />
          )}

          {tipo === "prazo" && (
            <>
              <label className="flex items-center gap-1 text-xs">
                Técnico <input type="date" name="prazoTecnico" className={`${inputClasses} w-40`} />
              </label>
              <label className="flex items-center gap-1 text-xs">
                Legal <input type="date" name="prazoLegal" className={`${inputClasses} w-40`} />
              </label>
              <label className="flex items-center gap-1 text-xs">
                ou deslocar <input type="number" name="deslocarDias" className={`${inputClasses} w-20`} placeholder="±dias" /> dias
              </label>
            </>
          )}

          {tipo === "responsavel" && (
            <select name="responsavelId" className={`${inputClasses} w-56`} aria-label="Novo responsável" defaultValue="">
              <option value="">Sem responsável</option>
              {usuarios.map((u) => (
                <option key={u.id} value={u.id}>{u.nome}</option>
              ))}
            </select>
          )}

          {tipo && (
            <Button type="submit" variante={tipo === "dispensar" ? "danger" : "primary"} tamanho="sm" carregando={salvando}>
              {rotulo[tipo]}
            </Button>
          )}
        </>
      )}
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={estado.ok ? "text-success" : "text-danger"}>{estado.msg}</span>}
    </form>
  );
}
