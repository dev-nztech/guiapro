"use client";
/**
 * Janela de confirmação no visual do sistema (no lugar do window.confirm do navegador).
 *
 * Uso:
 *   if (await confirmar({ mensagem: "Enviar agora?" })) ...
 *   <form onSubmit={(e) => confirmarEnvio(e, { mensagem: "Excluir?", perigo: true })}>      // confirma o envio do formulário
 *   <Button onClick={(e) => confirmarClique(e, { mensagem: "Excluir?" }, () => marcar())}>    // confirma o clique (e roda "depois")
 *
 * <Confirmacao /> fica montado uma vez no layout raiz.
 */
import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { Button } from "./button";

export interface OpcoesConfirmacao {
  titulo?: string;
  mensagem: ReactNode;
  /** texto do botão de confirmar (padrão "Confirmar") */
  confirmar?: string;
  cancelar?: string;
  /** ação destrutiva: botão vermelho e foco inicial em "Cancelar" */
  perigo?: boolean;
}

type Pedido = { o: OpcoesConfirmacao; responder: (ok: boolean) => void };
let abrir: ((p: Pedido) => void) | null = null;

/** Abre a janela e resolve true (confirmou) ou false (cancelou, Esc ou clique fora). */
export function confirmar(o: OpcoesConfirmacao | string): Promise<boolean> {
  const opcoes = typeof o === "string" ? { mensagem: o } : o;
  // sem a janela montada (não deveria acontecer): cai no do navegador para nunca pular a confirmação
  if (!abrir) return Promise.resolve(window.confirm(typeof opcoes.mensagem === "string" ? opcoes.mensagem : "Confirmar?"));
  return new Promise((responder) => abrir!({ o: opcoes, responder }));
}

/** Para onSubmit do formulário: segura o envio, pergunta e, se confirmar, envia de novo (com o mesmo botão). */
export function confirmarEnvio(e: FormEvent<HTMLFormElement>, o: OpcoesConfirmacao | string, depois?: () => void) {
  const form = e.currentTarget;
  if (form.dataset.confirmado === "1") {
    delete form.dataset.confirmado;
    return;
  }
  e.preventDefault();
  const botao = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
  void confirmar(o).then((ok) => {
    if (!ok) return;
    depois?.();
    form.dataset.confirmado = "1";
    form.requestSubmit(botao ?? undefined);
  });
}

/** Para onClick de botão: segura o clique, pergunta e, se confirmar, roda "depois" e repete o clique. */
export function confirmarClique(e: MouseEvent<HTMLButtonElement>, o: OpcoesConfirmacao | string, depois?: () => void) {
  const botao = e.currentTarget;
  if (botao.dataset.confirmado === "1") {
    delete botao.dataset.confirmado;
    depois?.();
    return;
  }
  e.preventDefault();
  void confirmar(o).then((ok) => {
    if (!ok) return;
    botao.dataset.confirmado = "1";
    botao.click();
  });
}

export function Confirmacao() {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const respondido = useRef(false);

  useEffect(() => {
    abrir = (p) => {
      respondido.current = false;
      setPedido(p);
    };
    return () => {
      abrir = null;
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (pedido && d && !d.open) d.showModal();
  }, [pedido]);

  const fechar = (ok: boolean) => {
    if (!pedido || respondido.current) return;
    respondido.current = true;
    pedido.responder(ok);
    ref.current?.close();
    setPedido(null);
  };

  const o = pedido?.o;
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirmacao-titulo"
      onCancel={(e) => {
        e.preventDefault();
        fechar(false);
      }}
      onClick={(e) => {
        if (e.target === ref.current) fechar(false); // clique no fundo escuro
      }}
      className="m-auto w-[26rem] rounded-xl bg-surface p-0 text-text shadow-[0_20px_60px_rgba(15,23,42,.35)] backdrop:bg-[rgba(15,23,42,.45)] backdrop:backdrop-blur-[2px]"
    >
      {o && (
        <div className="flex gap-4 p-5">
          <span
            aria-hidden
            className={`grid size-10 shrink-0 place-items-center rounded-full ${o.perigo ? "bg-status-atrasada-bg text-danger" : "bg-accent-soft text-accent"}`}
          >
            {o.perigo ? <AlertTriangle className="size-5" /> : <HelpCircle className="size-5" />}
          </span>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="space-y-1">
              <h2 id="confirmacao-titulo" className="text-base font-semibold">{o.titulo ?? (o.perigo ? "Confirmar exclusão" : "Confirmar")}</h2>
              <div className="text-sm text-text-muted">{o.mensagem}</div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variante="secondary" autoFocus={o.perigo} onClick={() => fechar(false)}>
                {o.cancelar ?? "Cancelar"}
              </Button>
              <Button type="button" variante={o.perigo ? "danger" : "primary"} autoFocus={!o.perigo} onClick={() => fechar(true)}>
                {o.confirmar ?? "Confirmar"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
