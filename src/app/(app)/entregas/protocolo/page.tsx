import Link from "next/link";
import { exigirSessao } from "@/data/sessao";
import { listarDemandas } from "@/data/demandas";
import { filtrosDeParams, paramsDeObjeto } from "@/lib/filtros-entregas";
import { competencia, dataCurta, formatarDocumento } from "@/lib/formato";
import { BotaoImprimir } from "@/components/imprimir";

export const metadata = { title: "Protocolo de entrega" };

/** Protocolo físico: documentos entregues, agrupados por empresa, com linha para assinatura do cliente. */
export default async function ProtocoloFisico({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirSessao();
  const params = paramsDeObjeto(await searchParams);
  if (!params.getAll("status").length) params.append("status", "entregues");
  const f = filtrosDeParams(params);
  const { linhas } = await listarDemandas(s, { ...f, ordem: "empresa", limite: 3000 });
  const grupos = new Map<string, typeof linhas>();
  for (const d of linhas) grupos.set(`${d.empresa}|${d.cnpjCpf}`, [...(grupos.get(`${d.empresa}|${d.cnpjCpf}`) ?? []), d]);
  const hoje = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(new Date());
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <Link href={`/entregas?${params}`} className="text-sm text-link hover:underline">‹ Lista de entregas</Link>
          <h1 className="text-lg font-semibold">Protocolo físico de entrega</h1>
          <p className="text-sm text-text-muted">{grupos.size} empresa(s), {linhas.length} documento(s) conforme os filtros da lista. Cada empresa sai numa folha.</p>
        </div>
        <BotaoImprimir />
      </div>
      {grupos.size === 0 && <p className="rounded-lg bg-surface p-6 text-sm text-text-muted shadow-sm">Nenhum documento entregue com esses filtros. Na lista, marque "Entregues" e filtre o período.</p>}
      {[...grupos.entries()].map(([k, itens]) => {
        const [empresa, doc] = k.split("|");
        return (
          <section key={k} className="break-after-page space-y-4 rounded-lg bg-surface p-6 shadow-sm print:rounded-none print:shadow-none">
            <header>
              <h2 className="text-base font-semibold">Protocolo de entrega de documentos</h2>
              <p className="text-sm">{empresa} · {formatarDocumento(doc)}</p>
              <p className="text-xs text-text-muted">Emitido em {hoje}</p>
            </header>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse text-sm">
                <thead><tr className="border-b-2 border-text text-left"><th className="py-1 pr-2">Documento</th><th className="py-1 pr-2">Competência</th><th className="py-1 pr-2">Vencimento</th><th className="py-1 pr-2">Protocolo</th></tr></thead>
                <tbody>
                  {itens.map((d) => (
                    <tr key={d.id} className="border-b border-border"><td className="py-1 pr-2">{d.obrigacao}</td><td className="py-1 pr-2">{competencia(d.competencia, d.competenciaRef)}</td><td className="py-1 pr-2">{dataCurta(d.prazoLegal)}</td><td className="py-1 pr-2">{d.protocolo ?? "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-2 gap-8 pt-10 text-sm">
              <div className="border-t border-text pt-1">Recebido por (nome e assinatura)</div>
              <div className="border-t border-text pt-1">Data: ____/____/________</div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
