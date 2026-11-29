import Link from "next/link";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { listarDemandas } from "@/data/demandas";
import { filtrosDeParams, opcoesStatus, paramsDeObjeto } from "@/lib/filtros-entregas";
import { estaAtrasada } from "@/lib/prazos";
import { competencia, dataCurta } from "@/lib/formato";
import { BotaoImprimir } from "@/components/imprimir";

export const metadata = { title: "Relatório de entregas" };
const rotStatus: Record<string, string> = { pendente: "Pendente", entregue: "Entregue", dispensada: "Dispensada", justificada: "Justificada" };

/** Relatório para imprimir/salvar em PDF, com comentários e justificativas. */
export default async function RelatorioEntregas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirSessao();
  const params = paramsDeObjeto(await searchParams);
  const f = filtrosDeParams(params);
  const { linhas, total } = await listarDemandas(s, { ...f, limite: 3000 });
  const hoje = hojeIso();
  const desc = [
    f.status.map((x) => opcoesStatus.find((o) => o.valor === x)?.rotulo).join(", "),
    f.legalDe || f.legalAte ? `prazo legal ${dataCurta(f.legalDe)} a ${dataCurta(f.legalAte)}` : "",
    f.compDe || f.compAte ? `competência ${f.compDe ?? "…"} a ${f.compAte ?? "…"}` : "",
    f.q ? `busca "${f.q}"` : "",
  ].filter(Boolean).join(" · ");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={`/entregas?${params}`} className="text-sm text-link hover:underline">‹ Lista de entregas</Link>
        <BotaoImprimir />
      </div>
      <header>
        <h1 className="text-lg font-semibold">Relatório de entregas</h1>
        <p className="text-sm text-text-muted">{desc} · {total} demanda(s){total > linhas.length ? ` (mostrando ${linhas.length})` : ""} · emitido por {s.nome} em {dataCurta(hoje)}</p>
      </header>
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse bg-surface text-xs">
          <thead><tr className="border-b-2 border-text text-left"><th className="p-1">Obrigação / Empresa</th><th className="p-1">Comp.</th><th className="p-1">Prazo legal</th><th className="p-1">Status</th><th className="p-1">Responsável</th><th className="p-1">Protocolo</th><th className="p-1">Comentários</th></tr></thead>
          <tbody>
            {linhas.map((d) => (
              <tr key={d.id} className="break-inside-avoid border-b border-border align-top">
                <td className="p-1"><strong>{d.obrigacao}</strong><div>{d.empresa}</div></td>
                <td className="p-1">{competencia(d.competencia, d.competenciaRef)}</td>
                <td className="p-1">{dataCurta(d.prazoLegal)}</td>
                <td className="p-1">{estaAtrasada(d.status, d.prazoLegal, hoje) ? "Atrasada" : rotStatus[d.status]}{d.entregueEm ? ` ${dataCurta(d.entregueEm.toISOString().slice(0, 10))}` : ""}</td>
                <td className="p-1">{d.responsavel ?? "—"}</td>
                <td className="p-1">{d.protocolo ?? "—"}</td>
                <td className="p-1 whitespace-pre-wrap">{[d.justificativa && `Justificativa: ${d.justificativa}`, d.comentarioInterno && `Interno: ${d.comentarioInterno}`].filter(Boolean).join("\n") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
