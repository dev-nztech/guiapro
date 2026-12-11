"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Check, RotateCcw, ShieldCheck, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import {
  alterarStatus,
  anexarProcesso,
  autorizarPasso,
  comentarProcesso,
  concluirPasso,
  editarPasso,
  editarProcesso,
  excluirAnexoProcesso,
  incluirPasso,
  reabrirPasso,
  emailAoCliente,
  pedirDocumentos,
  situacaoDocumento,
  alternarPortalProcesso,
  type Estado,
} from "../actions";

type Usuario = { id: number; nome: string };

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

function BotaoPasso({ acao, passoId, rotulo, Icone, variante = "secondary" }: { acao: (p: Estado, f: FormData) => Promise<Estado>; passoId: number; rotulo: string; Icone: typeof Check; variante?: "secondary" | "success" | "ghost" }) {
  const [estado, act, pend] = useActionState(acao, null);
  return (
    <form action={act} className="flex items-center gap-2">
      <input type="hidden" name="passoId" value={passoId} />
      <Button type="submit" tamanho="sm" variante={variante} carregando={pend}>
        <Icone className="size-3" aria-hidden /> {rotulo}
      </Button>
      <Msg e={estado} />
    </form>
  );
}

export function ConcluirPasso({ passoId, opcoes = [], email }: { passoId: number; opcoes?: string[]; email?: { texto: string; para: string[] } }) {
  const [estado, act, pend] = useActionState(concluirPasso, null);
  if (!opcoes.length && !email) return <BotaoPasso acao={concluirPasso} passoId={passoId} rotulo="Concluir" Icone={Check} variante="success" />;
  return (
    <form action={act} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="passoId" value={passoId} />
      {opcoes.length > 0 && (
        <>
          <label htmlFor={`esc-${passoId}`} className="text-xs font-semibold">Resposta</label>
          <select id={`esc-${passoId}`} name="escolha" required defaultValue="" className="h-8 rounded-md border border-border-input bg-surface px-2 text-sm">
            <option value="" disabled>Escolha…</option>
            {opcoes.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </>
      )}
      {email && (
        <details className="w-full rounded-md bg-surface-alt p-2 text-xs" open>
          <summary className="cursor-pointer font-semibold">E-mail ao cliente ao concluir {email.para.length ? `(para ${email.para.join(", ")})` : "(empresa sem e-mail)"}</summary>
          <label className="mt-2 flex items-center gap-2"><input type="checkbox" name="emailEnviar" defaultChecked={email.para.length > 0} disabled={!email.para.length} /> Enviar</label>
          <label htmlFor={`em-${passoId}`} className="sr-only">Texto do e-mail</label>
          <textarea id={`em-${passoId}`} name="emailTexto" rows={5} defaultValue={email.texto} className={`${inputClasses} mt-1 h-auto w-full py-2`} />
        </details>
      )}
      <Button type="submit" tamanho="sm" variante="success" carregando={pend}><Check className="size-3" aria-hidden /> {opcoes.length ? "Decidir e concluir" : "Concluir"}</Button>
      <Msg e={estado} />
    </form>
  );
}

export function EmailCliente({ processoId, para }: { processoId: number; para: string[] }) {
  const [estado, act, pend] = useActionState(emailAoCliente, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  if (!para.length) return <p className="text-xs text-text-muted">A empresa não tem contato com e-mail para receber.</p>;
  return (
    <form ref={ref} action={act} className="space-y-2">
      <input type="hidden" name="processoId" value={processoId} />
      <p className="text-xs text-text-muted">Para: {para.join(", ")}</p>
      <Input name="assunto" required placeholder="Assunto" aria-label="Assunto" />
      <Textarea name="texto" rows={4} required placeholder="Mensagem ao cliente" aria-label="Mensagem" />
      <div className="flex items-center gap-2"><Button type="submit" tamanho="sm" carregando={pend}>Enviar e-mail</Button><Msg e={estado} /></div>
    </form>
  );
}

export function PedirDocumentos({ processoId }: { processoId: number }) {
  const [estado, act, pend] = useActionState(pedirDocumentos, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={act} className="space-y-2">
      <input type="hidden" name="processoId" value={processoId} />
      <Textarea name="itens" rows={3} required placeholder={"Um documento por linha, ex.:\nRG e CPF dos sócios\nComprovante de endereço"} aria-label="Documentos a pedir" />
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="avisar" defaultChecked /> Mandar e-mail ao cliente com o link de envio</label>
      <div className="flex flex-wrap items-center gap-2"><Button type="submit" tamanho="sm" variante="secondary" carregando={pend}>Pedir documentos</Button><Msg e={estado} /></div>
    </form>
  );
}

function BotaoSituacao({ docId, status, rotulo }: { docId: number; status: string; rotulo: string }) {
  const [, act, pend] = useActionState(situacaoDocumento, null);
  return (
    <form action={act}>
      <input type="hidden" name="docId" value={docId} />
      <input type="hidden" name="status" value={status} />
      <button disabled={pend} className="text-xs text-link hover:underline">{rotulo}</button>
    </form>
  );
}

export function SituacaoDoc({ docId, status }: { docId: number; status: string }) {
  return (
    <span className="inline-flex gap-2">
      {status !== "recebido" && <BotaoSituacao docId={docId} status="recebido" rotulo="marcar recebido" />}
      {status === "pendente" && <BotaoSituacao docId={docId} status="dispensado" rotulo="dispensar" />}
      {status !== "pendente" && <BotaoSituacao docId={docId} status="pendente" rotulo="voltar a pendente" />}
    </span>
  );
}

export function PortalProcesso({ processoId, visivel }: { processoId: number; visivel: boolean }) {
  const [estado, act, pend] = useActionState(alternarPortalProcesso, null);
  return (
    <form action={act} className="flex flex-wrap items-center gap-2 text-xs">
      <input type="hidden" name="processoId" value={processoId} />
      <span>{visivel ? "O cliente acompanha este processo no portal." : "Oculto no portal do cliente."}</span>
      <Button type="submit" tamanho="sm" variante="ghost" carregando={pend}>{visivel ? "Ocultar do cliente" : "Mostrar ao cliente"}</Button>
      <Msg e={estado} />
    </form>
  );
}
export function ReabrirPasso({ passoId }: { passoId: number }) {
  return <BotaoPasso acao={reabrirPasso} passoId={passoId} rotulo="Reabrir" Icone={RotateCcw} variante="ghost" />;
}
export function AutorizarPasso({ passoId }: { passoId: number }) {
  return <BotaoPasso acao={autorizarPasso} passoId={passoId} rotulo="Autorizar" Icone={ShieldCheck} />;
}

export function EditarPasso({ passoId, responsavelId, prazo, usuarios }: { passoId: number; responsavelId: number | null; prazo: string | null; usuarios: Usuario[] }) {
  const [estado, acao, pend] = useActionState(editarPasso, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="passoId" value={passoId} />
      <select name="responsavelId" defaultValue={responsavelId ?? ""} aria-label="Responsável do passo" className={`${inputClasses} h-8 w-44 text-xs`}>
        <option value="">Sem responsável</option>
        {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
      </select>
      <input type="date" name="prazo" defaultValue={prazo ?? ""} aria-label="Prazo do passo" className={`${inputClasses} h-8 w-36 text-xs`} />
      <Button type="submit" tamanho="sm" variante="ghost" carregando={pend}>Salvar</Button>
      <Msg e={estado} />
    </form>
  );
}

export function IncluirPasso({ processoId, usuarios, gestorId }: { processoId: number; usuarios: Usuario[]; gestorId: number | null }) {
  const [estado, acao, pend] = useActionState(incluirPasso, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <form ref={ref} action={acao} className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
      <input type="hidden" name="processoId" value={processoId} />
      <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
        Novo passo
        <input name="titulo" required placeholder="Ex.: Protocolar na Junta Comercial" className={inputClasses} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        Responsável
        <select name="responsavelId" defaultValue={gestorId ?? ""} className={`${inputClasses} w-44`}>
          <option value="">—</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        Prazo
        <input type="date" name="prazo" className={`${inputClasses} w-40`} />
      </label>
      <Button type="submit" variante="secondary" carregando={pend}>Incluir passo</Button>
      <Msg e={estado} />
    </form>
  );
}

export function StatusForm({ processoId, status }: { processoId: number; status: string }) {
  const [estado, acao, pend] = useActionState(alterarStatus, null);
  const [novo, setNovo] = useState(status);
  return (
    <form action={acao} className="space-y-2">
      <input type="hidden" name="processoId" value={processoId} />
      <div className="flex flex-wrap items-center gap-2">
        <select name="status" value={novo} onChange={(e) => setNovo(e.target.value)} aria-label="Status do processo" className={`${inputClasses} w-48`}>
          <option value="em_andamento">Em andamento</option>
          <option value="concluido">Concluído</option>
          <option value="suspenso">Suspenso</option>
          <option value="desistencia">Desistência</option>
        </select>
        {(novo === "suspenso" || novo === "desistencia") && (
          <input name="motivo" required placeholder="Motivo" aria-label="Motivo" className={`${inputClasses} w-56`} />
        )}
        <Button type="submit" variante="secondary" carregando={pend} disabled={novo === status}>Alterar status</Button>
      </div>
      {estado?.erros?.motivo && <p className="text-xs text-danger">{estado.erros.motivo}</p>}
      <Msg e={estado} />
    </form>
  );
}

export function EditarProcessoForm({ processoId, nome, gestorId, previsao, observacoes, usuarios }: { processoId: number; nome: string; gestorId: number | null; previsao: string; observacoes: string | null; usuarios: Usuario[] }) {
  const [estado, acao, pend] = useActionState(editarProcesso, null);
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="grid gap-3 md:grid-cols-3">
      <input type="hidden" name="processoId" value={processoId} />
      <Field label="Nome" htmlFor="p_nome" erro={e.nome}>
        <Input id="p_nome" name="nome" defaultValue={nome} required />
      </Field>
      <Field label="Gestor" htmlFor="p_gestor">
        <select id="p_gestor" name="gestorId" defaultValue={gestorId ?? ""} className={inputClasses}>
          <option value="">Sem gestor</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      </Field>
      <Field label="Previsão" htmlFor="p_prev" erro={e.previsao}>
        <Input id="p_prev" name="previsao" type="date" defaultValue={previsao} required />
      </Field>
      <div className="md:col-span-3">
        <Field label="Observações" htmlFor="p_obs">
          <Textarea id="p_obs" name="observacoes" rows={2} defaultValue={observacoes ?? ""} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variante="secondary" carregando={pend}>Salvar</Button>
        <Msg e={estado} />
      </div>
    </form>
  );
}

export function AnexarForm({ processoId, passos }: { processoId: number; passos: { id: number; titulo: string }[] }) {
  const [estado, acao, pend] = useActionState(anexarProcesso, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <form ref={ref} action={acao} className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
      <input type="hidden" name="processoId" value={processoId} />
      <label className="flex flex-col gap-1 text-xs font-semibold">
        Arquivo
        <input type="file" name="arquivo" required className="text-sm" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        Passo (opcional)
        <select name="passoId" className={`${inputClasses} w-56`} defaultValue="">
          <option value="">Processo todo</option>
          {passos.map((p) => <option key={p.id} value={p.id}>{p.titulo}</option>)}
        </select>
      </label>
      <Button type="submit" variante="secondary" carregando={pend}><Upload className="size-4" aria-hidden /> Anexar</Button>
      <Msg e={estado} />
    </form>
  );
}

export function ExcluirAnexo({ id }: { id: number }) {
  const [, acao, pend] = useActionState(excluirAnexoProcesso, null);
  return (
    <form
      action={acao}
      onSubmit={(e) => confirmarEnvio(e, { mensagem: "Excluir este arquivo do processo?", confirmar: "Excluir", perigo: true })}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" tamanho="sm" variante="ghost" carregando={pend} aria-label="Excluir arquivo"><Trash2 className="size-3" aria-hidden /></Button>
    </form>
  );
}

export function ComentarForm({ processoId }: { processoId: number }) {
  const [estado, acao, pend] = useActionState(comentarProcesso, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <form ref={ref} action={acao} className="flex items-start gap-2 print:hidden">
      <input type="hidden" name="processoId" value={processoId} />
      <label htmlFor="texto" className="sr-only">Comentário</label>
      <Input id="texto" name="texto" placeholder="Adicionar comentário ao histórico" className="flex-1" />
      <Button type="submit" variante="secondary" carregando={pend}>Comentar</Button>
    </form>
  );
}
