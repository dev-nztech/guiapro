"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Ban, MessageCircle, Send, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import {
  alterarPrazo,
  alterarResponsavel,
  cancelarEnvio,
  comentar,
  dispensar,
  enviarAnexo,
  enviarWhatsapp,
  excluirAnexo,
  justificarAtraso,
  registrarBaixa,
  voltarParaPendente,
  type Estado,
} from "./actions";

function Aviso({ estado }: { estado: Estado }) {
  if (!estado?.msg) return null;
  return (
    <p role={estado.ok ? "status" : "alert"} className={`rounded-md px-3 py-2 text-sm ${estado.ok ? "bg-status-entregue-bg text-status-entregue-fg" : "bg-status-atrasada-bg text-status-atrasada-fg"}`}>
      {estado.msg}
    </p>
  );
}

export function BaixaForm({ id, destinatarios, envioPadrao = "nao" }: { id: number; destinatarios: string[]; envioPadrao?: string }) {
  const [estado, acao, salvando] = useActionState(registrarBaixa, null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [envio, setEnvio] = useState(destinatarios.length > 0 ? envioPadrao : "nao");
  const podeEnviar = destinatarios.length > 0;
  const rotuloBotao = {
    nao: "Salvar baixa",
    imediato: "Salvar baixa e enviar agora",
    agendado: "Salvar baixa e agendar envio",
    pre_agendado: "Salvar baixa e deixar na fila",
  }[envio];
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Aviso estado={estado} />
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Protocolo da entrega" htmlFor="protocolo" dica="Em branco: segue a configuração do escritório" erro={e.protocolo}>
          <Input id="protocolo" name="protocolo" maxLength={120} />
        </Field>
        <Field label="Vencimento da guia" htmlFor="vencimento" erro={e.vencimento}>
          <Input id="vencimento" name="vencimento" type="date" />
        </Field>
        <div />
      </div>

      <Field label="Guia / documento" htmlFor="arquivo" dica="PDF, imagem, ZIP, XML ou TXT, até 30 MB" erro={e.arquivo}>
        <label
          htmlFor="arquivo"
          className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-border-input bg-surface-alt px-4 py-3 text-sm text-text-muted hover:border-accent"
        >
          <Upload className="size-4" aria-hidden />
          {nomeArquivo ?? "Clique para escolher o arquivo"}
        </label>
        <input
          id="arquivo"
          name="arquivo"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.zip,.xml,.txt"
          className="sr-only"
          onChange={(ev) => setNomeArquivo(ev.target.files?.[0]?.name ?? null)}
        />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold">Enviar a guia ao cliente por e-mail?</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["nao", "Não enviar"],
              ["imediato", "Enviar agora"],
              ["agendado", "No horário do departamento"],
              ["pre_agendado", "Junto com o próximo envio"],
            ] as const
          ).map(([valor, rotulo]) => (
            <label
              key={valor}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                envio === valor ? "border-accent bg-surface-hover font-semibold" : "border-border-input"
              } ${valor !== "nao" && !podeEnviar ? "cursor-not-allowed opacity-50" : ""}`}
            >
              <input
                type="radio"
                name="envio"
                value={valor}
                checked={envio === valor}
                disabled={valor !== "nao" && !podeEnviar}
                onChange={() => setEnvio(valor)}
              />
              {rotulo}
            </label>
          ))}
        </div>
        <p className="text-xs text-text-muted">
          {podeEnviar ? `Para: ${destinatarios.join(", ")}` : "Para enviar, cadastre na empresa um contato com e-mail marcado para receber guias."}
        </p>
        {e.envio && <p className="text-xs text-danger">{e.envio}</p>}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Mensagem para o cliente (vai no e-mail)" htmlFor="comentarioCliente">
          <Textarea id="comentarioCliente" name="comentarioCliente" rows={3} />
        </Field>
        <Field label="Comentário interno" htmlFor="comentarioInterno">
          <Textarea id="comentarioInterno" name="comentarioInterno" rows={3} />
        </Field>
      </div>
      <Button type="submit" variante="success" carregando={salvando}>{rotuloBotao}</Button>
    </form>
  );
}

export function WhatsappButton({ anexoId }: { anexoId: number }) {
  const [estado, acao, enviando] = useActionState(enviarWhatsapp, null);
  return (
    <form action={acao} className="flex items-center gap-2">
      <input type="hidden" name="anexoId" value={anexoId} />
      <Button type="submit" variante="secondary" tamanho="sm" carregando={enviando}>
        <MessageCircle className="size-3" aria-hidden /> Enviar pelo WhatsApp
      </Button>
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
    </form>
  );
}

export function EnviarAnexoButton({ anexoId }: { anexoId: number }) {
  const [estado, acao, enviando] = useActionState(enviarAnexo, null);
  return (
    <form action={acao} className="flex items-center gap-2">
      <input type="hidden" name="anexoId" value={anexoId} />
      <Button type="submit" variante="secondary" tamanho="sm" carregando={enviando}>
        <Send className="size-3" aria-hidden /> Enviar por e-mail
      </Button>
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
    </form>
  );
}

export function DispensaForm({ id, exigeJustificativa }: { id: number; exigeJustificativa: boolean }) {
  const [estado, acao, salvando] = useActionState(dispensar, null);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Aviso estado={estado} />
      <Field label={`Justificativa${exigeJustificativa ? "" : " (opcional)"}`} htmlFor="justificativa" erro={estado?.erros?.justificativa}>
        <Textarea id="justificativa" name="justificativa" rows={2} required={exigeJustificativa} placeholder="Ex.: empresa sem movimento no mês" />
      </Field>
      <Button type="submit" variante="danger" carregando={salvando}>Dispensar</Button>
    </form>
  );
}

export function VoltarPendenteForm({ id }: { id: number }) {
  const [estado, acao, salvando] = useActionState(voltarParaPendente, null);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Aviso estado={estado} />
      <Field label="Motivo" htmlFor="motivo" erro={estado?.erros?.motivo}>
        <Input id="motivo" name="motivo" required placeholder="Ex.: baixa feita na empresa errada" />
      </Field>
      <Button type="submit" variante="secondary" carregando={salvando}>Voltar para pendente</Button>
    </form>
  );
}

export function PrazoForm({ id, prazoTecnico, prazoLegal }: { id: number; prazoTecnico: string; prazoLegal: string }) {
  const [estado, acao, salvando] = useActionState(alterarPrazo, null);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Aviso estado={estado} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Prazo técnico" htmlFor="prazoTecnico" erro={estado?.erros?.prazoTecnico}>
          <Input id="prazoTecnico" name="prazoTecnico" type="date" defaultValue={prazoTecnico} required />
        </Field>
        <Field label="Prazo legal" htmlFor="prazoLegal" erro={estado?.erros?.prazoLegal}>
          <Input id="prazoLegal" name="prazoLegal" type="date" defaultValue={prazoLegal} required />
        </Field>
      </div>
      <Button type="submit" variante="secondary" carregando={salvando}>Salvar prazos</Button>
    </form>
  );
}

export function ComentarioForm({ id }: { id: number }) {
  const [estado, acao, salvando] = useActionState(comentar, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <form ref={ref} action={acao} className="flex items-start gap-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="texto" className="sr-only">Comentário</label>
      <Input id="texto" name="texto" placeholder="Adicionar comentário ao histórico" className="flex-1" />
      <Button type="submit" variante="secondary" carregando={salvando}>Comentar</Button>
    </form>
  );
}

export function JustificarForm({ id, atual }: { id: number; atual: string | null }) {
  const [estado, acao, salvando] = useActionState(justificarAtraso, null);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Aviso estado={estado} />
      <Field label="Motivo do atraso" htmlFor="just_atraso" erro={estado?.erros?.justificativa}>
        <Textarea id="just_atraso" name="justificativa" rows={2} required defaultValue={atual ?? ""} placeholder="Ex.: cliente não enviou o movimento" />
      </Field>
      <Button type="submit" variante="secondary" carregando={salvando}>{atual ? "Atualizar justificativa" : "Justificar atraso"}</Button>
    </form>
  );
}

export function ResponsavelForm({ id, atual, usuarios }: { id: number; atual: number | null; usuarios: { id: number; nome: string }[] }) {
  const [estado, acao, salvando] = useActionState(alterarResponsavel, null);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Aviso estado={estado} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="sr-only" htmlFor="responsavelId">Responsável</label>
        <select id="responsavelId" name="responsavelId" defaultValue={atual ?? ""} className={`${inputClasses} max-w-64`}>
          <option value="">Sem responsável</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>{u.nome}</option>
          ))}
        </select>
        <Button type="submit" variante="secondary" carregando={salvando}>Trocar</Button>
      </div>
    </form>
  );
}

export function AnexoAcoes({ anexoId, naFila, podeExcluir }: { anexoId: number; naFila: boolean; podeExcluir: boolean }) {
  const [eC, aC, pC] = useActionState(cancelarEnvio, null);
  const [eE, aE, pE] = useActionState(excluirAnexo, null);
  const msg = eC?.msg ?? eE?.msg;
  return (
    <span className="flex items-center gap-2">
      {naFila && (
        <form action={aC}>
          <input type="hidden" name="anexoId" value={anexoId} />
          <Button type="submit" variante="ghost" tamanho="sm" carregando={pC}>
            <Ban className="size-3" aria-hidden /> Cancelar envio
          </Button>
        </form>
      )}
      {podeExcluir && (
        <form
          action={aE}
          onSubmit={(ev) => confirmarEnvio(ev, { mensagem: "Excluir este arquivo? Ele será apagado do servidor.", confirmar: "Excluir", perigo: true })}
        >
          <input type="hidden" name="anexoId" value={anexoId} />
          <Button type="submit" variante="ghost" tamanho="sm" carregando={pE} aria-label="Excluir arquivo">
            <Trash2 className="size-3" aria-hidden /> Excluir
          </Button>
        </form>
      )}
      {msg && <span role="status" className="text-xs text-text-muted">{msg}</span>}
    </span>
  );
}
