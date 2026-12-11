"use client";
/**
 * Exclusão segura em telas de lista e de ficha (empresas, obrigações).
 * A ação do servidor apaga só os itens sem movimento e devolve os bloqueados com o motivo (ResultadoExclusao).
 *
 * Lista:  <ListaComExclusao> ... <BotaoModoExclusao/> ... <BarraExclusao/> ... coluna com
 *         `hidden group-data-[sel=true]:table-cell` contendo <SelecionarTodas/> / <SelecionarItem/> ... </ListaComExclusao>
 * Ficha:  <ExcluirItem .../>
 */
import { createContext, useActionState, useContext, useEffect, useState, type ReactNode } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import type { ResultadoExclusao, TipoExclusao } from "@/lib/exclusao";

type AcaoExclusao = (p: ResultadoExclusao, f: FormData) => Promise<ResultadoExclusao>;

const FORM_LOTE = "excluir-lote";

function contar(n: number, tipo: TipoExclusao, sufixoSing: string, sufixoPlur: string) {
  return n === 1 ? `1 ${tipo.singular} ${sufixoSing}` : `${n} ${tipo.plural} ${sufixoPlur}`;
}

function Resultado({ r, tipo }: { r: ResultadoExclusao; tipo: TipoExclusao }) {
  if (!r) return null;
  if (r.erro) return <p role="alert" className="text-sm text-danger">{r.erro}</p>;
  return (
    <div role="status" className="space-y-2 text-sm">
      {r.excluidas.length > 0 && <p className="text-success">{contar(r.excluidas.length, tipo, "excluída", "excluídas")}.</p>}
      {r.bloqueadas.length > 0 && (
        <div className="rounded-lg bg-status-atrasada-bg p-3 text-status-atrasada-fg">
          <p className="font-semibold">
            {contar(r.bloqueadas.length, tipo, "não pode ser excluída", "não podem ser excluídas")} porque já têm movimento no sistema
            (para parar de gerar demandas, {tipo.alternativa}):
          </p>
          <ul className="mt-1 list-disc pl-5">
            {r.bloqueadas.map((b) => <li key={b.id}><a href={`${tipo.href}/${b.id}`} className="underline">{b.nome}</a>: {b.motivos.join(", ")}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Na ficha: exclui se não houver movimento; senão explica o que impede. */
export function ExcluirItem({ acao, tipo, id, nome, motivos, saemJunto }: { acao: AcaoExclusao; tipo: TipoExclusao; id: number; nome: string; motivos: string[]; saemJunto: string }) {
  const [r, enviar, pend] = useActionState(acao, null);
  if (motivos.length) {
    return <p className="text-sm text-text-muted">Não é possível excluir: a {tipo.singular} tem {motivos.join(", ")}. Para que ela pare de gerar demandas, {tipo.alternativa}.</p>;
  }
  return (
    <form action={enviar} className="space-y-2"
      onSubmit={(e) => confirmarEnvio(e, { titulo: `Excluir ${tipo.singular}`, mensagem: <>Excluir <b>{nome}</b>? {saemJunto} Não tem volta.</>, confirmar: "Excluir", perigo: true })}>
      <p className="text-sm text-text-muted">Esta {tipo.singular} ainda não tem movimento no sistema e pode ser excluída. {saemJunto}</p>
      <input type="hidden" name="ids" value={id} />
      <input type="hidden" name="voltar" value="1" />
      <Button type="submit" variante="danger" carregando={pend}><Trash2 className="size-4" aria-hidden /> Excluir {tipo.singular}</Button>
      <Resultado r={r} tipo={tipo} />
    </form>
  );
}

type Modo = { ativo: boolean; alternar: (v: boolean) => void };
const ModoExclusao = createContext<Modo>({ ativo: false, alternar: () => {} });

function marcadas() {
  return [...document.querySelectorAll<HTMLInputElement>(`input[form="${FORM_LOTE}"][name="ids"]`)];
}

function avisarSelecao() {
  document.dispatchEvent(new Event("selecao-exclusao"));
}

/** Envolve a página da lista: caixas e barra só aparecem no modo de exclusão (atributo data-sel no grupo). */
export function ListaComExclusao({ children }: { children: ReactNode }) {
  const [ativo, setAtivo] = useState(false);
  const alternar = (v: boolean) => {
    if (!v) for (const c of [...marcadas(), ...document.querySelectorAll<HTMLInputElement>("input[data-todas]")]) c.checked = false;
    setAtivo(v);
  };
  return (
    <ModoExclusao.Provider value={{ ativo, alternar }}>
      <div className="group space-y-4" data-sel={ativo}>{children}</div>
    </ModoExclusao.Provider>
  );
}

/** Botão do cabeçalho que liga/desliga o modo de exclusão. */
export function BotaoModoExclusao({ rotulo }: { rotulo: string }) {
  const { ativo, alternar } = useContext(ModoExclusao);
  return (
    <Button type="button" variante="secondary" onClick={() => alternar(!ativo)} aria-pressed={ativo}>
      {ativo ? <><X className="size-4" aria-hidden /> Cancelar exclusão</> : <><Trash2 className="size-4" aria-hidden /> {rotulo}</>}
    </Button>
  );
}

/** Caixa de seleção de uma linha (ligada ao formulário da barra). */
export function SelecionarItem({ id, nome }: { id: number; nome: string }) {
  return <input type="checkbox" name="ids" value={id} form={FORM_LOTE} aria-label={`Selecionar ${nome}`} className="caixa" />;
}

/** Caixa no cabeçalho da tabela: marca/desmarca todas da página. */
export function SelecionarTodas() {
  return (
    <input type="checkbox" aria-label="Selecionar todas da página" className="caixa" value="todas" data-todas
      onChange={(e) => { for (const c of marcadas()) c.checked = e.currentTarget.checked; avisarSelecao(); }} />
  );
}

/** Barra do modo de exclusão: quantas marcadas, Cancelar, Excluir e o resultado. */
export function BarraExclusao({ acao, tipo }: { acao: AcaoExclusao; tipo: TipoExclusao }) {
  const { ativo, alternar } = useContext(ModoExclusao);
  const [r, enviar, pend] = useActionState(acao, null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const recontar = () => setN(marcadas().filter((c) => c.checked).length);
    recontar();
    document.addEventListener("change", recontar);
    document.addEventListener("selecao-exclusao", recontar);
    return () => {
      document.removeEventListener("change", recontar);
      document.removeEventListener("selecao-exclusao", recontar);
    };
  }, [r, ativo]);
  return (
    <>
      {ativo && (
        <form id={FORM_LOTE} action={enviar}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-danger/30 bg-surface px-4 py-2.5 shadow-sm"
          onSubmit={(e) => confirmarEnvio(e, {
            titulo: `Excluir ${tipo.plural}`,
            mensagem: `Excluir ${n === 1 ? `a ${tipo.singular} selecionada` : `as ${n} ${tipo.plural} selecionadas`}? Só serão excluídas as que não têm movimento no sistema (${tipo.movimento}); as outras ficam como estão e aparecem na lista com o motivo.`,
            confirmar: "Excluir",
            perigo: true,
          })}>
          <span className="text-sm">
            <b>{n === 0 ? `Nenhuma ${tipo.singular} selecionada` : contar(n, tipo, "selecionada", "selecionadas")}</b>
            <span className="text-text-muted"> · marque na lista abaixo; só {tipo.plural} sem movimento podem ser excluídas.</span>
          </span>
          <div className="ml-auto flex gap-2">
            <Button type="button" variante="ghost" tamanho="sm" onClick={() => alternar(false)}>Cancelar</Button>
            <Button type="submit" variante="danger" tamanho="sm" disabled={n === 0} carregando={pend}><Trash2 className="size-4" aria-hidden /> Excluir</Button>
          </div>
        </form>
      )}
      <Resultado r={r} tipo={tipo} />
    </>
  );
}
