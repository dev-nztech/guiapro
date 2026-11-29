"use client";
import { useActionState, useRef, useEffect } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { baixarGuia, baixarIdentificadas, definirEmpresa, descartarGuia, enviarGuias, lerPastaAgora, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

const OPCOES_ENVIO = [
  ["nao", "Não enviar ao cliente"],
  ["imediato", "Enviar por e-mail agora"],
  ["agendado", "Agendar no horário do departamento"],
  ["pre_agendado", "Junto com o próximo envio"],
] as const;

export function SelectEnvio({ padrao, id }: { padrao: string; id: string }) {
  return (
    <select id={id} name="envio" defaultValue={padrao} aria-label="Envio ao cliente" className={`${inputClasses} h-8 w-56 text-xs`}>
      {OPCOES_ENVIO.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
    </select>
  );
}

export function EnviarPdfs() {
  const [estado, acao, pend] = useActionState(enviarGuias, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={acao} className="flex flex-wrap items-center gap-3">
      <label htmlFor="pdfs" className="sr-only">PDFs das guias</label>
      <input id="pdfs" name="arquivos" type="file" accept="application/pdf,.pdf" multiple required className="text-sm" />
      <Button type="submit" carregando={pend}><Upload className="size-4" aria-hidden /> Ler guias</Button>
      <Msg e={estado} />
    </form>
  );
}

export function BaixarTodas({ n, padrao }: { n: number; padrao: string }) {
  const [estado, acao, pend] = useActionState(baixarIdentificadas, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <SelectEnvio padrao={padrao} id="envio-todas" />
      <Button type="submit" variante="success" carregando={pend} disabled={!n}>Dar baixa nas {n} identificada(s)</Button>
      <Msg e={estado} />
    </form>
  );
}

export function BaixarUma({ id, demandas, escolhida, padrao }: { id: number; demandas: { id: number; rotulo: string }[]; escolhida: number | null; padrao: string }) {
  const [estado, acao, pend] = useActionState(baixarGuia, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="demandaId" defaultValue={escolhida ?? ""} aria-label="Demanda" className={`${inputClasses} h-8 w-80 text-xs`}>
        <option value="">Escolha a demanda…</option>
        {demandas.map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}
      </select>
      <SelectEnvio padrao={padrao} id={`envio-${id}`} />
      <Button type="submit" variante="success" tamanho="sm" carregando={pend}>Dar baixa</Button>
      <Msg e={estado} />
    </form>
  );
}

export function EscolherEmpresa({ id, empresas }: { id: number; empresas: { id: number; nome: string }[] }) {
  const [estado, acao, pend] = useActionState(definirEmpresa, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="empresaId" required defaultValue="" aria-label="Empresa" className={`${inputClasses} h-8 w-80 text-xs`}>
        <option value="" disabled>Escolha a empresa…</option>
        {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
      </select>
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Usar esta empresa</Button>
      <Msg e={estado} />
    </form>
  );
}

export function Descartar({ id }: { id: number }) {
  const [estado, acao, pend] = useActionState(descartarGuia, null);
  return (
    <form action={acao}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="ghost" tamanho="sm" carregando={pend}>Descartar</Button>
      {estado && !estado.ok && <Msg e={estado} />}
    </form>
  );
}

export function LerPasta() {
  const [estado, acao, pend] = useActionState(lerPastaAgora, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Ler a pasta agora</Button>
      <Msg e={estado} />
    </form>
  );
}
