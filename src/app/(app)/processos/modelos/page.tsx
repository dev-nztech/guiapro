import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarModelos } from "@/data/processos";
import { botaoClasses } from "@/components/ui/button";

export default async function ModelosPage() {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const modelos = await listarModelos(s);
  return (
    <div className="space-y-4">
      <Link href="/processos" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Gestão de processos
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Modelos de processo</h1>
        <Link href="/processos/modelos/novo" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Novo modelo</Link>
      </div>
      <p className="text-sm text-text-muted">O modelo é a receita: os passos, quem faz cada um e em quantos dias. Mudar o modelo não altera processos já iniciados.</p>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Modelo</th>
              <th className="px-4 py-2 font-semibold">Departamento</th>
              <th className="px-4 py-2 text-right font-semibold">Passos</th>
              <th className="px-4 py-2 text-right font-semibold">Dias previstos</th>
              <th className="px-4 py-2 text-right font-semibold">Em andamento</th>
              <th className="px-4 py-2 font-semibold">Situação</th>
            </tr>
          </thead>
          <tbody>
            {modelos.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-text-muted">Nenhum modelo ainda. <Link href="/processos/modelos/novo" className="font-semibold text-link underline">Criar o primeiro</Link></td></tr>
            )}
            {modelos.map((m) => (
              <tr key={m.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                <td className="px-4 py-2"><Link href={`/processos/modelos/${m.id}`} className="font-semibold text-link hover:underline">{m.nome}</Link></td>
                <td className="px-4 py-2 text-xs">{m.departamento ?? "—"}</td>
                <td className="px-4 py-2 text-right tabular-nums">{Number(m.passos)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{m.diasPrevistos}</td>
                <td className="px-4 py-2 text-right tabular-nums">{Number(m.emAndamento)}</td>
                <td className="px-4 py-2 text-xs">{m.ativo ? "Ativo" : "Inativo"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
