"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Check, Copy, Link2, Mail, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmar } from "@/components/ui/confirmacao";
import { inputClasses } from "@/components/ui/field";
import { analisar, gerarCobrancasAgora, gerarLink, lembretesAgora, loteDocs, type Estado } from "./actions";

export function BotoesRotina() {
  const [pend, iniciar] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const rodar = (f: () => Promise<Estado>) => iniciar(async () => setMsg((await f())?.msg ?? null));
  return (
    <div className="flex flex-wrap items-center gap-2">
      {msg && <span role="status" className="text-xs text-text-muted">{msg}</span>}
      <Button variante="secondary" carregando={pend} onClick={() => rodar(gerarCobrancasAgora)}><RefreshCw className="size-4" aria-hidden /> Gerar cobranças</Button>
      <Button
        variante="secondary"
        carregando={pend}
        onClick={async () => {
          const ok = await confirmar({
            titulo: "Enviar lembretes",
            mensagem: "Enviar agora os e-mails de lembrete para os clientes com documentos pendentes?",
            confirmar: "Enviar lembretes",
          });
          if (ok) rodar(lembretesAgora);
        }}
      >
        <Mail className="size-4" aria-hidden /> Enviar lembretes
      </Button>
    </div>
  );
}

export function LinkEnvio({ empresaId }: { empresaId: number }) {
  const [pend, iniciar] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variante="ghost" tamanho="sm" carregando={pend} onClick={() => iniciar(async () => setLink((await gerarLink(empresaId))?.link ?? null))}>
        <Link2 className="size-3" aria-hidden /> Link de envio
      </Button>
      {link && (
        <>
          <input readOnly value={link} aria-label="Link de envio" className={`${inputClasses} h-7 w-72 text-xs`} onFocus={(e) => e.target.select()} />
          <Button
            type="button"
            variante="ghost"
            tamanho="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopiado(true);
            }}
          >
            <Copy className="size-3" aria-hidden /> {copiado ? "Copiado" : "Copiar"}
          </Button>
        </>
      )}
    </span>
  );
}

export function AnalisarDoc({ id, status }: { id: number; status: string }) {
  const [estado, acao, pend] = useActionState(analisar, null);
  const [recusar, setRecusar] = useState(false);
  useEffect(() => {
    if (estado?.ok) setRecusar(false);
  }, [estado]);
  if (status === "validado" || status === "dispensado")
    return (
      <form action={acao}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="acao" value="reabrir" />
        <Button type="submit" variante="ghost" tamanho="sm" carregando={pend}>Reabrir</Button>
      </form>
    );
  return (
    <form action={acao} className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="acao" defaultValue="" />
      {status === "recebido" && (
        <Button type="submit" onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("acao")) as HTMLInputElement).value = "validar"; }} variante="success" tamanho="sm" carregando={pend}><Check className="size-3" aria-hidden /> Validar</Button>
      )}
      {(status === "recebido" || status === "pendente") && !recusar && status === "recebido" && (
        <Button type="button" variante="ghost" tamanho="sm" onClick={() => setRecusar(true)}><X className="size-3" aria-hidden /> Recusar</Button>
      )}
      {recusar && (
        <>
          <input name="motivo" required placeholder="Motivo (o cliente vê)" aria-label="Motivo da recusa" className={`${inputClasses} h-7 w-48 text-xs`} />
          <Button type="submit" onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("acao")) as HTMLInputElement).value = "recusar"; }} variante="danger" tamanho="sm" carregando={pend}>Recusar</Button>
        </>
      )}
      {!recusar && (
        <Button type="submit" onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("acao")) as HTMLInputElement).value = "dispensar"; }} variante="ghost" tamanho="sm" carregando={pend}>Dispensar</Button>
      )}
      {estado?.msg && !estado.ok && <span role="alert" className="text-xs text-danger">{estado.msg}</span>}
    </form>
  );
}

const seletor = 'input[type="checkbox"][name="ids"][form="lote-docs"]';

export function MarcarTodosDocs() {
  return (
    <input
      type="checkbox"
      className="caixa"
      aria-label="Selecionar todos da página"
      onChange={(ev) => {
        document.querySelectorAll<HTMLInputElement>(seletor).forEach((c) => (c.checked = ev.target.checked));
        document.dispatchEvent(new Event("lote-mudou"));
      }}
    />
  );
}

export function LoteDocs() {
  const [estado, acao, pend] = useActionState(loteDocs, null);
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
    <form id="lote-docs" action={acao} className="flex flex-wrap items-center gap-3 rounded-lg bg-surface px-4 py-3 text-sm shadow-sm">
      <span className="text-text-muted">{qtd ? `${qtd} selecionado(s)` : "Marque os documentos para agir em lote"}</span>
      {qtd > 0 && (
        <>
          <select name="acao" value={tipo} onChange={(e) => setTipo(e.target.value)} required aria-label="O que fazer" className={`${inputClasses} w-48`}>
            <option value="">O que fazer?</option>
            <option value="validar">Validar</option>
            <option value="dispensar">Dispensar</option>
          </select>
          {tipo === "dispensar" && <input name="motivo" placeholder="Motivo (opcional)" aria-label="Motivo" className={`${inputClasses} w-56`} />}
          {tipo && <Button type="submit" tamanho="sm" carregando={pend}>Aplicar em {qtd}</Button>}
        </>
      )}
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={estado.ok ? "text-success" : "text-danger"}>{estado.msg}</span>}
    </form>
  );
}
