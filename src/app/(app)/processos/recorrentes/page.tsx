import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { listarEmpresasAtivas, listarModelos, listarRecorrentes } from "@/data/processos";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { dataCurta } from "@/lib/formato";
import { rotuloFrequencia, type Frequencia } from "@/lib/recorrencia";
import { AcoesRecorrente, GerarAgora, NovaRecorrencia } from "./client";

export default async function RecorrentesPage() {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const [lista, empresas, modelos, usuarios] = await Promise.all([listarRecorrentes(s), listarEmpresasAtivas(s), listarModelos(s, true), listarUsuariosAtivos(s)]);
  return (
    <div className="space-y-4">
      <Link href="/processos" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Gestão de processos
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Processos recorrentes</h1>
        <GerarAgora />
      </div>
      <p className="text-sm text-text-muted">
        Um processo que se repete (folha mensal, balancete trimestral, IRPF anual) é iniciado sozinho na data. Para rodar sem abrir esta tela, agende{" "}
        <code className="rounded bg-surface-hover px-1">npm run gerar-processos</code> diariamente no Agendador de Tarefas do Windows.
      </p>

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Empresa</th>
              <th className="px-4 py-2 font-semibold">Modelo</th>
              <th className="px-4 py-2 font-semibold">Gestor</th>
              <th className="px-4 py-2 font-semibold">Frequência</th>
              <th className="px-4 py-2 font-semibold">Próximo início</th>
              <th className="px-4 py-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-text-muted">Nenhuma recorrência cadastrada.</td></tr>}
            {lista.map((r) => (
              <tr key={r.id} className={`border-b border-border last:border-0 ${r.ativo ? "" : "text-text-muted"}`}>
                <td className="px-4 py-2">{r.empresa}</td>
                <td className="px-4 py-2">{r.modelo}</td>
                <td className="px-4 py-2 text-xs">{r.gestor ?? "—"}</td>
                <td className="px-4 py-2 text-xs">{rotuloFrequencia[r.frequencia as Frequencia]}</td>
                <td className="px-4 py-2 text-xs tabular-nums">{r.ativo ? dataCurta(r.proximaData) : "Pausada"}</td>
                <td className="px-4 py-2 text-right"><AcoesRecorrente id={r.id} ativo={r.ativo} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <NovaRecorrencia empresas={empresas} modelos={modelos.map((m) => ({ id: m.id, nome: m.nome }))} usuarios={usuarios} hoje={hojeIso()} meuId={s.userId} />
    </div>
  );
}
