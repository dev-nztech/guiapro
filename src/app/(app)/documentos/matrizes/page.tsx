import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarMatrizes } from "@/data/documentos";
import { botaoClasses } from "@/components/ui/button";

export default async function MatrizesPage() {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const matrizes = await listarMatrizes(s);
  return (
    <div className="space-y-4">
      <Link href="/documentos" className="inline-flex items-center gap-1 text-sm text-link hover:underline"><ArrowLeft className="size-4" aria-hidden /> AC Docs</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Matrizes de documentos</h1>
        <Link href="/documentos/matrizes/novo" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Nova matriz</Link>
      </div>
      <p className="text-sm text-text-muted">A matriz é a lista do que pedir ao cliente (extratos, notas, folha de ponto…), quando e de quais empresas.</p>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Matriz</th>
              <th className="px-4 py-2 font-semibold">Frequência</th>
              <th className="px-4 py-2 text-right font-semibold">Documentos</th>
              <th className="px-4 py-2 text-right font-semibold">Empresas</th>
              <th className="px-4 py-2 font-semibold">Situação</th>
            </tr>
          </thead>
          <tbody>
            {matrizes.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-text-muted">Nenhuma matriz. <Link href="/documentos/matrizes/novo" className="font-semibold text-link underline">Criar a primeira</Link></td></tr>}
            {matrizes.map((m) => (
              <tr key={m.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                <td className="px-4 py-2"><Link href={`/documentos/matrizes/${m.id}`} className="font-semibold text-link hover:underline">{m.nome}</Link><div className="text-xs text-text-muted">{m.departamento ?? ""}</div></td>
                <td className="px-4 py-2 text-xs">{m.frequencia === "mensal" ? `Mensal, até o dia ${m.diaVencimento}` : "Envio único"}</td>
                <td className="px-4 py-2 text-right tabular-nums">{Number(m.itens)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{Number(m.empresas)}</td>
                <td className="px-4 py-2 text-xs">{m.ativo ? "Ativa" : "Inativa"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
