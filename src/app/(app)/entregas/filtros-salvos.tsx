"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, LayoutDashboard, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { alternarPainel, excluirFiltro, salvarFiltro } from "./filtros-actions";

type Filtro = { id: number; nome: string; consulta: string; noPainel: boolean };

export function FiltrosSalvos({ filtros, consultaAtual, tela = "entregas" }: { filtros: Filtro[]; consultaAtual: string; tela?: string }) {
  const [abrir, setAbrir] = useState(false);
  const [estado, acao, pend] = useActionState(salvarFiltro, null);
  const [, excluir] = useActionState(excluirFiltro, null);
  const [, painel] = useActionState(alternarPainel, null);
  useEffect(() => { if (estado?.ok) setAbrir(false); }, [estado]);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold text-text-muted">Meus filtros:</span>
      {filtros.length === 0 && <span className="text-text-muted">nenhum salvo</span>}
      {filtros.map((f) => (
        <span key={f.id} className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 ${f.consulta === consultaAtual ? "bg-accent text-on-accent" : "bg-surface-alt"}`}>
          <Link href={`/${tela}?${f.consulta}`} className="hover:underline">{f.nome}</Link>
          <form action={painel}><input type="hidden" name="id" value={f.id} /><button title={f.noPainel ? "Tirar do painel" : "Mostrar no painel"} aria-label={f.noPainel ? `Tirar ${f.nome} do painel` : `Mostrar ${f.nome} no painel`} className={f.noPainel ? "" : "opacity-50"}><LayoutDashboard className="size-3" aria-hidden /></button></form>
          <form action={excluir}><input type="hidden" name="id" value={f.id} /><button aria-label={`Excluir filtro ${f.nome}`}><X className="size-3" aria-hidden /></button></form>
        </span>
      ))}
      {!abrir ? (
        <button type="button" onClick={() => setAbrir(true)} className="inline-flex items-center gap-1 text-link hover:underline"><Bookmark className="size-3" aria-hidden /> Salvar filtro atual</button>
      ) : (
        <form action={acao} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="consulta" value={consultaAtual} />
          <input type="hidden" name="tela" value={tela} />
          <label className="sr-only" htmlFor="nome-filtro">Nome do filtro</label>
          <input id="nome-filtro" name="nome" required autoFocus placeholder="Nome (ex.: Fiscal atrasadas)" className={`${inputClasses} h-7 w-56 text-xs`} />
          <label className="flex items-center gap-1"><input type="checkbox" name="noPainel" /> mostrar no painel</label>
          <Button type="submit" tamanho="sm" carregando={pend}>Salvar</Button>
          <button type="button" onClick={() => setAbrir(false)} className="text-text-muted">cancelar</button>
        </form>
      )}
      {estado && !estado.ok && <span role="alert" className="text-danger">{estado.msg}</span>}
    </div>
  );
}
