"use client";
import { useActionState, useState } from "react";
import { Pause, Play, PlayCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cancelarPedido, pausarRotina, pedirExecucao, retomarRotina, salvarAvisos, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

/** "Rodar agora" com confirmação na própria linha (mais explícita quando a rotina manda e-mails). */
export function RodarAgora({ rotina, titulo, enviaEmail, pausada }: { rotina: string; titulo: string; enviaEmail?: boolean; pausada?: boolean }) {
  const [estado, acao, pend] = useActionState(pedirExecucao, null);
  const [confirmar, setConfirmar] = useState(false);
  if (estado?.ok) return <Msg e={estado} />;
  if (!confirmar)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variante="secondary" tamanho="sm" onClick={() => setConfirmar(true)}><PlayCircle aria-hidden /> Rodar agora</Button>
        <Msg e={estado} />
      </div>
    );
  return (
    <form action={acao} className="space-y-2 rounded-md bg-surface-alt p-3 text-xs">
      <input type="hidden" name="rotina" value={rotina} />
      <p>
        Rodar <strong>{titulo}</strong> agora? Começa em até 1 minuto, com as mesmas travas do agendamento.
        {enviaEmail && <> <strong className="text-warning">Esta rotina manda e-mails</strong> (as que já saíram hoje não são repetidas).</>}
        {pausada && <> A rotina está pausada, mas o "Rodar agora" executa assim mesmo.</>}
      </p>
      <div className="flex gap-2">
        <Button type="submit" tamanho="sm" carregando={pend}><Play aria-hidden /> Sim, rodar</Button>
        <Button type="button" variante="ghost" tamanho="sm" onClick={() => setConfirmar(false)}>Cancelar</Button>
      </div>
      <Msg e={estado} />
    </form>
  );
}

export function PausarRetomar({ rotina, pausada }: { rotina: string; pausada: boolean }) {
  const [estPausa, pausar, pendPausa] = useActionState(pausarRotina, null);
  const [estRet, retomar, pendRet] = useActionState(retomarRotina, null);
  const [aberto, setAberto] = useState(false);
  if (pausada)
    return (
      <form action={retomar} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="rotina" value={rotina} />
        <Button type="submit" variante="secondary" tamanho="sm" carregando={pendRet}><Play aria-hidden /> Retomar</Button>
        <Msg e={estRet} />
      </form>
    );
  if (!aberto)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variante="ghost" tamanho="sm" onClick={() => setAberto(true)}><Pause aria-hidden /> Pausar</Button>
        {estPausa?.ok && <Msg e={estPausa} />}
      </div>
    );
  return (
    <form action={pausar} className="space-y-3 rounded-md bg-surface-alt p-3">
      <input type="hidden" name="rotina" value={rotina} />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Field label="Motivo (visível para os administradores)" htmlFor={`mot-${rotina}`}>
          <Input id={`mot-${rotina}`} name="motivo" required minLength={5} maxLength={255} placeholder="Ex.: migração de dados dos clientes" />
        </Field>
        <Field label="Por quanto tempo" htmlFor={`prz-${rotina}`}>
          <Select id={`prz-${rotina}`} name="prazo" defaultValue="24h">
            <option value="4h">4 horas</option>
            <option value="24h">24 horas</option>
            <option value="3d">3 dias</option>
            <option value="7d">7 dias (máximo)</option>
          </Select>
        </Field>
      </div>
      {rotina === "backup" && (
        <label className="flex items-center gap-2.5 text-xs text-warning"><input type="checkbox" name="confirmaBackup" /> Entendo que, pausado, o sistema fica sem backup diário.</label>
      )}
      <p className="text-xs text-text-muted">No fim do prazo a rotina volta sozinha. Enquanto estiver pausada, aparece uma faixa amarela no topo para os administradores.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" tamanho="sm" carregando={pendPausa}><Pause aria-hidden /> Pausar</Button>
        <Button type="button" variante="ghost" tamanho="sm" onClick={() => setAberto(false)}>Cancelar</Button>
        <Msg e={estPausa} />
      </div>
    </form>
  );
}

export function CancelarPedido({ id }: { id: number }) {
  const [estado, acao, pend] = useActionState(cancelarPedido, null);
  if (estado?.ok) return <Msg e={estado} />;
  return (
    <form action={acao}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="ghost" tamanho="sm" carregando={pend}><X aria-hidden /> Cancelar</Button>
    </form>
  );
}

export function AvisosForm({ emails, erro, atraso, envPadrao }: { emails: string; erro: boolean; atraso: boolean; envPadrao: boolean }) {
  const [estado, acao, pend] = useActionState(salvarAvisos, null);
  return (
    <form action={acao} className="space-y-4">
      <Field label="Quem recebe os avisos" htmlFor="av-emails" dica={envPadrao ? "Vazio = usa a variável ALERTA_EMAIL do servidor (está definida)." : "Separe vários e-mails por vírgula."}>
        <Input id="av-emails" name="emails" defaultValue={emails} placeholder="ti@escritorio.com.br, gestor@escritorio.com.br" />
      </Field>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="erro" defaultChecked={erro} /> Avisar quando uma rotina der erro</label>
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="atraso" defaultChecked={atraso} /> Avisar quando uma rotina atrasar (e quando normalizar)</label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" carregando={pend}>Salvar avisos</Button>
        <Msg e={estado} />
      </div>
    </form>
  );
}
