"use client";
import { useActionState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { enviarDocumento } from "./actions";

export function EnviarDocForm({ cobrancaId, token }: { cobrancaId: number; token?: string }) {
  const [estado, acao, pend] = useActionState(enviarDocumento, null);
  if (estado?.ok) return <p role="status" className="text-sm font-semibold text-success">{estado.msg}</p>;
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      {token && <input type="hidden" name="token" value={token} />}
      <input type="hidden" name="cobrancaId" value={cobrancaId} />
      <input type="file" name="arquivos" multiple required aria-label="Arquivo" className="text-sm" />
      <Button type="submit" tamanho="sm" carregando={pend}><Upload className="size-4" aria-hidden /> Enviar</Button>
      {estado?.msg && <span role="alert" className="text-xs text-danger">{estado.msg}</span>}
    </form>
  );
}
