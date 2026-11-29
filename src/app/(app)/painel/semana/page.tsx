import Link from "next/link";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { planejamentoSemanal } from "@/data/painel";
import { addDias, fromIso } from "@/lib/prazos";
import { competencia, dataCurta } from "@/lib/formato";
import { botaoClasses } from "@/components/ui/button";
import { Imprimir } from "./imprimir";
import { EnviarPlanejamento } from "../personalizar";

const diaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });

/** segunda-feira da semana de `iso` */
function segunda(iso: string) {
  const dow = fromIso(iso).getUTCDay(); // 0 dom
  return addDias(iso, dow === 0 ? -6 : 1 - dow);
}

export default async function SemanaPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const s = await exigirSessao();
  const { semana } = await searchParams;
  const ini = segunda(/^\d{4}-\d{2}-\d{2}$/.test(semana ?? "") ? semana! : hojeIso());
  const fim = addDias(ini, 6);
  const linhas = await planejamentoSemanal(s, ini, fim);

  const grupos = new Map<string, typeof linhas>();
  for (const l of linhas) {
    const k = l.responsavel ?? "Sem responsável";
    grupos.set(k, [...(grupos.get(k) ?? []), l]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2">
          <Link href={`/painel/semana?semana=${addDias(ini, -7)}`} className={botaoClasses("ghost", "sm")}>‹ Semana anterior</Link>
          <Link href={`/painel/semana?semana=${addDias(ini, 7)}`} className={botaoClasses("ghost", "sm")}>Próxima semana ›</Link>
        </div>
        <div className="flex flex-wrap items-center gap-2"><EnviarPlanejamento /><Imprimir /></div>
      </div>
      <h1 className="text-lg font-semibold">
        Planejamento semanal · {dataCurta(ini)} a {dataCurta(fim)}
      </h1>
      <p className="text-sm text-text-muted">Demandas pendentes com prazo técnico nesta semana, por responsável.</p>
      {grupos.size === 0 && <p className="rounded-lg bg-surface p-6 text-center text-text-muted shadow-sm">Nada pendente com prazo técnico nesta semana.</p>}
      {[...grupos.entries()].map(([resp, itens]) => {
        const minutos = itens.reduce((a, i) => a + (i.tempoPrevistoMin ?? 0), 0);
        return (
          <section key={resp} className="break-inside-avoid overflow-x-auto rounded-lg bg-surface shadow-sm print:shadow-none">
            <h2 className="flex justify-between px-4 pt-4 text-sm font-semibold">
              <span>{resp}</span>
              <span className="font-normal text-text-muted">
                {itens.length} demanda(s){minutos ? ` · ~${Math.round(minutos / 60)} h previstas` : ""}
              </span>
            </h2>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left text-xs text-text-muted">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Dia</th>
                    <th className="px-4 py-2 font-semibold">Obrigação</th>
                    <th className="px-4 py-2 font-semibold">Empresa</th>
                    <th className="px-4 py-2 font-semibold">Competência</th>
                    <th className="px-4 py-2 font-semibold">Prazo legal</th>
                  </tr>
                </thead>
                <tbody>
                  {itens.map((i) => (
                    <tr key={i.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-1.5 capitalize">{diaSemana.format(fromIso(i.prazoTecnico))} {dataCurta(i.prazoTecnico)}</td>
                      <td className="px-4 py-1.5"><Link href={`/entregas/${i.id}`} className="text-link hover:underline">{i.obrigacao}</Link></td>
                      <td className="px-4 py-1.5">{i.empresa} <span className="text-xs text-text-muted">[{i.codigoInterno ?? "—"}]</span></td>
                      <td className="px-4 py-1.5">{competencia(i.competencia, i.competenciaRef)}</td>
                      <td className="px-4 py-1.5">{dataCurta(i.prazoLegal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
