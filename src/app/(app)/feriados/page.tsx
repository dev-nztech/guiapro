import Link from "next/link";
import { and, asc, gte, lte } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { dataCurta } from "@/lib/formato";
import { botaoClasses } from "@/components/ui/button";
import { ImportarNacionais, NovoFeriado, RemoverFeriado } from "./client";

const semana = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

export default async function FeriadosPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const s = await exigirSessao();
  const { ano: anoParam } = await searchParams;
  const ano = Number(anoParam) || new Date().getFullYear();
  const lista = await db
    .select()
    .from(t.feriados)
    .where(and(gte(t.feriados.data, `${ano}-01-01`), lte(t.feriados.data, `${ano}-12-31`)))
    .orderBy(asc(t.feriados.data));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold">Feriados {ano}</h1>
          <Link href={`/feriados?ano=${ano - 1}`} className={botaoClasses("ghost", "sm")}>‹ {ano - 1}</Link>
          <Link href={`/feriados?ano=${ano + 1}`} className={botaoClasses("ghost", "sm")}>{ano + 1} ›</Link>
        </div>
        {s.perm.configuracoes && <ImportarNacionais ano={ano} />}
      </div>
      <p className="text-sm text-text-muted">
        Feriados entram no cálculo de dia útil. Os municipais valem para empresas com o mesmo código IBGE; os estaduais, para a mesma UF.
        Mudanças valem para demandas geradas depois — as já geradas mantêm o prazo.
      </p>
      {s.perm.configuracoes && <NovoFeriado />}
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Data</th>
              <th className="px-4 py-2 font-semibold">Descrição</th>
              <th className="px-4 py-2 font-semibold">Abrangência</th>
              <th className="px-4 py-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-12 text-center text-text-muted">Nenhum feriado cadastrado para {ano}.</td></tr>
            )}
            {lista.map((f) => (
              <tr key={f.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 tabular-nums">{dataCurta(f.data)} <span className="text-xs text-text-muted">{semana.format(new Date(`${f.data}T00:00:00Z`))}</span></td>
                <td className="px-4 py-2">{f.descricao}</td>
                <td className="px-4 py-2 text-xs">
                  {f.abrangencia === "nacional" ? "Nacional" : f.abrangencia === "estadual" ? `Estadual · ${f.uf}` : `Municipal · ${f.uf ? `${f.uf} · ` : ""}IBGE ${f.municipioIbge}`}
                </td>
                <td className="px-4 py-2 text-right">{s.perm.configuracoes && <RemoverFeriado id={f.id} descricao={f.descricao} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
