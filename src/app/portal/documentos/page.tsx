import Link from "next/link";
import { Download } from "lucide-react";
import { documentosDoCliente, exigirSessaoPortal } from "@/data/portal";
import { competencia, dataCurta } from "@/lib/formato";

const POR = 50;

export default async function DocumentosPortal({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const s = await exigirSessaoPortal();
  const pagina = Math.max(1, Number((await searchParams).p) || 1);
  const docs = await documentosDoCliente(s, POR + 1, (pagina - 1) * POR);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Documentos</h1>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Documento</th>
              <th className="px-4 py-2 font-semibold">Competência</th>
              <th className="px-4 py-2 font-semibold">Vencimento</th>
              <th className="px-4 py-2 font-semibold">Enviado em</th>
            </tr>
          </thead>
          <tbody>
            {docs.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-text-muted">Nenhum documento.</td></tr>}
            {docs.slice(0, POR).map((d) => (
              <tr key={d.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2">
                  <a href={`/api/portal/documentos/${d.id}`} className="inline-flex items-center gap-1 text-link hover:underline">
                    <Download className="size-4" aria-hidden /> {d.obrigacao}
                  </a>
                  <div className="text-xs text-text-muted">{d.nome} · {d.departamento}</div>
                  {d.comentario && <div className="text-xs">{d.comentario}</div>}
                </td>
                <td className="px-4 py-2">{competencia(d.competencia, d.competenciaRef)}</td>
                <td className="px-4 py-2">{dataCurta(d.vencimento)}</td>
                <td className="px-4 py-2 text-xs">{dataCurta((d.enviadoEm ?? d.criadoEm).toISOString().slice(0, 10))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between text-sm">
        {pagina > 1 ? <Link href={`/portal/documentos?p=${pagina - 1}`} className="text-link hover:underline">‹ Mais recentes</Link> : <span />}
        {docs.length > POR && <Link href={`/portal/documentos?p=${pagina + 1}`} className="text-link hover:underline">Mais antigos ›</Link>}
      </div>
    </div>
  );
}
