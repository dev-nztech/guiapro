"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClasses } from "@/components/ui/field";
import { alternarSilencio, atualizarSolicitacao, iniciarProcessoDaSolicitacao, responder } from "../actions";

type Opcao = { id: number; nome: string };

export function ResponderForm({ id, comCliente, status, respostas }: { id: number; comCliente: boolean; status: string; respostas: { id: number; titulo: string; texto: string }[] }) {
  const [estado, acao, pend] = useActionState(responder, null);
  const [texto, setTexto] = useState("");
  const [interna, setInterna] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) {
      ref.current?.reset();
      setTexto("");
    }
  }, [estado]);
  return (
    <form ref={ref} action={acao} className={`space-y-3 rounded-lg p-4 shadow-sm ${interna ? "bg-status-justificada-bg" : "bg-surface"}`}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{comCliente ? (interna ? "Nota interna (o cliente não vê)" : "Responder ao cliente") : "Responder"}</h2>
        {respostas.length > 0 && (
          <select
            aria-label="Inserir resposta padrão"
            defaultValue=""
            onChange={(e) => {
              const r = respostas.find((x) => String(x.id) === e.target.value);
              if (r) setTexto((t) => (t ? `${t}\n\n${r.texto}` : r.texto));
              e.target.value = "";
            }}
            className={`${inputClasses} h-8 w-56 text-xs`}
          >
            <option value="">Inserir resposta padrão…</option>
            {respostas.map((r) => <option key={r.id} value={r.id}>{r.titulo}</option>)}
          </select>
        )}
      </div>
      <label htmlFor="resp_texto" className="sr-only">Mensagem</label>
      <textarea id="resp_texto" name="texto" rows={5} required value={texto} onChange={(e) => setTexto(e.target.value)} className={`${inputClasses} h-auto py-2`} />
      {estado?.erros?.texto && <p className="text-xs text-danger">{estado.erros.texto}</p>}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <input type="file" name="arquivos" multiple aria-label="Anexar arquivos" className="text-sm" />
        {comCliente && (
          <label className="flex items-center gap-2"><input type="checkbox" name="interna" checked={interna} onChange={(e) => setInterna(e.target.checked)} /> Nota interna</label>
        )}
        {comCliente && !interna && <label className="flex items-center gap-2"><input type="checkbox" name="avisar" defaultChecked /> Avisar por e-mail</label>}
        <label className="flex items-center gap-2">
          e mudar para
          <select name="novoStatus" defaultValue="" className={`${inputClasses} h-8 w-48 text-xs`}>
            <option value="">(manter {status === "aberta" ? "→ em andamento" : "status"})</option>
            <option value="em_andamento">Em andamento</option>
            {comCliente && <option value="aguardando_cliente">Aguardando cliente</option>}
            <option value="finalizada">Finalizada</option>
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" carregando={pend}>{interna ? "Salvar nota" : "Enviar"}</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}

export function DadosForm({ id, status, responsavelId, departamentoId, prazo, usuarios, departamentos }: { id: number; status: string; responsavelId: number | null; departamentoId: number | null; prazo: string | null; usuarios: Opcao[]; departamentos: Opcao[] }) {
  const [estado, acao, pend] = useActionState(atualizarSolicitacao, null);
  return (
    <form action={acao} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Status" htmlFor="d_status">
        <select id="d_status" name="status" defaultValue={status} className={inputClasses}>
          <option value="aberta">Aberta</option>
          <option value="em_andamento">Em andamento</option>
          <option value="aguardando_cliente">Aguardando cliente</option>
          <option value="finalizada">Finalizada</option>
        </select>
      </Field>
      <Field label="Responsável principal" htmlFor="d_resp">
        <select id="d_resp" name="responsavelId" defaultValue={responsavelId ?? ""} className={inputClasses}>
          <option value="">Sem responsável</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>
      </Field>
      <Field label="Departamento" htmlFor="d_depto">
        <select id="d_depto" name="departamentoId" defaultValue={departamentoId ?? ""} className={inputClasses}>
          <option value="">—</option>
          {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </select>
      </Field>
      <Field label="Prazo" htmlFor="d_prazo" erro={estado?.erros?.prazo}>
        <Input id="d_prazo" name="prazo" type="date" defaultValue={prazo ?? ""} />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variante="secondary" carregando={pend}>Salvar</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}

export function IniciarProcessoForm({ id, modelos }: { id: number; modelos: Opcao[] }) {
  const [estado, acao, pend] = useActionState(iniciarProcessoDaSolicitacao, null);
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && estado.id) router.push(`/processos/${estado.id}`);
  }, [estado, router]);
  return (
    <form action={acao} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <select name="modeloId" defaultValue="" aria-label="Modelo do processo" className={inputClasses}>
        <option value="">Sem modelo (usa o assunto como nome)</option>
        {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
      </select>
      <Button type="submit" variante="secondary" carregando={pend}>Iniciar processo</Button>
      {estado?.msg && !estado.ok && <p role="alert" className="text-xs text-danger">{estado.msg}</p>}
    </form>
  );
}

export function Silenciar({ id, silenciada }: { id: number; silenciada: boolean }) {
  const [estado, acao, pend] = useActionState(alternarSilencio, null);
  return (
    <form action={acao} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="ghost" tamanho="sm" carregando={pend}>{silenciada ? "🔔 Reativar notificações" : "🔕 Silenciar"}</Button>
      {estado?.msg && <span role="status" className="text-xs text-text-muted">{estado.msg}</span>}
    </form>
  );
}
