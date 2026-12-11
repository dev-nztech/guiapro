"use client";
import { useActionState, useEffect, useRef } from "react";
import { Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { inputClasses } from "@/components/ui/field";
import { enviarArquivoEmpresa, excluirArquivoEmpresa } from "./arquivos-actions";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

interface Arquivo {
  id: number;
  nome: string;
  descricao: string | null;
  tamanho: number;
  departamento: string | null;
  criadoEm: Date;
  enviadoPor: string | null;
}

function Excluir({ id }: { id: number }) {
  const [, acao, pendente] = useActionState(excluirArquivoEmpresa, null);
  return (
    <form
      action={acao}
      onSubmit={(e) => confirmarEnvio(e, { mensagem: "Excluir este arquivo da empresa?", confirmar: "Excluir", perigo: true })}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="ghost" tamanho="sm" carregando={pendente} aria-label="Excluir arquivo">
        <Trash2 className="size-3" aria-hidden />
      </Button>
    </form>
  );
}

export function ArquivosEmpresa({ empresaId, arquivos, departamentos, podeEditar }: { empresaId: number; arquivos: Arquivo[]; departamentos: { id: number; nome: string }[]; podeEditar: boolean }) {
  const [estado, acao, enviando] = useActionState(enviarArquivoEmpresa, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">Arquivos da empresa</h2>
      <p className="text-xs text-text-muted">Contrato social, procurações, certidões e outros documentos permanentes.</p>
      {arquivos.length === 0 ? (
        <p className="text-sm text-text-muted">Nenhum arquivo ainda.</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {arquivos.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
              <a href={`/api/empresa-arquivos/${a.id}`} className="inline-flex items-center gap-1 text-link hover:underline">
                <Download className="size-4" aria-hidden /> {a.descricao || a.nome}
              </a>
              {a.descricao && <span className="text-xs text-text-muted">{a.nome}</span>}
              <span className="text-xs text-text-muted">{a.departamento ?? "Todos os departamentos"}</span>
              <span className="text-xs text-text-muted">{(a.tamanho / 1024).toFixed(0)} KB · {dataHora.format(a.criadoEm)}{a.enviadoPor ? ` · ${a.enviadoPor}` : ""}</span>
              {podeEditar && <span className="ml-auto"><Excluir id={a.id} /></span>}
            </li>
          ))}
        </ul>
      )}
      {podeEditar && (
        <form ref={ref} action={acao} className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
          <input type="hidden" name="empresaId" value={empresaId} />
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Arquivo
            <input type="file" name="arquivo" required className="text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Descrição
            <input name="descricao" placeholder="Ex.: Contrato social 2024" className={`${inputClasses} w-56`} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Departamento
            <select name="departamentoId" className={`${inputClasses} w-44`} defaultValue="">
              <option value="">Todos</option>
              {departamentos.map((d) => (
                <option key={d.id} value={d.id}>{d.nome}</option>
              ))}
            </select>
          </label>
          <Button type="submit" variante="secondary" carregando={enviando}>Enviar arquivo</Button>
          {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
        </form>
      )}
    </section>
  );
}
