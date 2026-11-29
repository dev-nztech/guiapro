import Link from "next/link";
import { exigirPermissao } from "@/data/sessao";
import { responsaveisPorDepartamento } from "@/data/relatorios";
import { CabecalhoRelatorio } from "../filtros";

export default async function ResponsaveisPage() {
  const s = await exigirPermissao((p) => p.relatorios);
  const { deptos, linhas } = await responsaveisPorDepartamento(s);
  return (
    <div className="space-y-4">
      <CabecalhoRelatorio titulo="Responsáveis por departamento" descricao="Em cinza: sem responsável na empresa, vale o padrão do departamento." csv="/api/relatorios/responsaveis" />
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Empresa</th>
              {deptos.map((d) => <th key={d.id} className="px-3 py-2 font-semibold">{d.nome}</th>)}
            </tr>
          </thead>
          <tbody>
            {linhas.map((e) => (
              <tr key={e.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2"><Link href={`/empresas/${e.id}`} className="text-link hover:underline">{e.nome}</Link>{e.codigo ? <span className="text-xs text-text-muted"> [{e.codigo}]</span> : null}</td>
                {e.responsaveis.map((r, i) => (
                  <td key={i} className={`px-3 py-2 text-xs ${r.nome ? "" : "text-text-muted"}`}>{r.nome ?? r.padrao ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
