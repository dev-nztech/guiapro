import Link from "next/link";
import { ArrowLeft, FileSpreadsheet } from "lucide-react";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import type { FiltrosRel } from "@/data/relatorios";

type Opcao = { id: number; nome: string };

export function CabecalhoRelatorio({ titulo, descricao, csv }: { titulo: string; descricao: string; csv?: string }) {
  return (
    <>
      <Link href="/relatorios" className="inline-flex items-center gap-1 text-sm text-link hover:underline print:hidden"><ArrowLeft className="size-4" aria-hidden /> Relatórios</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">{titulo}</h1>
          <p className="text-sm text-text-muted">{descricao}</p>
        </div>
        {csv && <a href={csv} className={`${botaoClasses("secondary")} print:hidden`}><FileSpreadsheet className="size-4" aria-hidden /> Exportar</a>}
      </div>
    </>
  );
}

export function FiltrosForm({ f, deptos, usuarios, obrigacoes }: { f: FiltrosRel; deptos?: Opcao[]; usuarios?: Opcao[]; obrigacoes?: Opcao[] }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm print:hidden">
      <label className="flex flex-col gap-1 text-xs font-semibold">Prazo legal de<input type="date" name="de" defaultValue={f.de} className={inputClasses} /></label>
      <label className="flex flex-col gap-1 text-xs font-semibold">até<input type="date" name="ate" defaultValue={f.ate} className={inputClasses} /></label>
      {deptos && (
        <label className="flex flex-col gap-1 text-xs font-semibold">Departamento
          <select name="depto" defaultValue={f.departamentoId ?? ""} className={inputClasses}>
            <option value="">Todos</option>
            {deptos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </label>
      )}
      {usuarios && (
        <label className="flex flex-col gap-1 text-xs font-semibold">Responsável
          <select name="resp" defaultValue={f.responsavelId ?? ""} className={inputClasses}>
            <option value="">Todos</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </label>
      )}
      {obrigacoes && (
        <label className="flex flex-col gap-1 text-xs font-semibold">Obrigação
          <select name="obrig" defaultValue={f.obrigacaoId ?? ""} className={inputClasses}>
            <option value="">Todas</option>
            {obrigacoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
        </label>
      )}
      <button className={botaoClasses("primary")}>Aplicar</button>
    </form>
  );
}

export const qs = (f: FiltrosRel) =>
  new URLSearchParams(Object.entries({ de: f.de, ate: f.ate, depto: f.departamentoId, resp: f.responsavelId, obrig: f.obrigacaoId }).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])).toString();
