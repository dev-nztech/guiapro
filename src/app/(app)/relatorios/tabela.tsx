import { horas, pct } from "@/lib/apla";

export interface LinhaMetricas {
  chave: string | number;
  nome: React.ReactNode;
  total: number;
  noPrazo: number;
  comAtraso: number;
  dispensadas: number;
  vencidas: number;
  abertas: number;
  tempoMin: number;
  pontualidade: number | null;
  extra?: React.ReactNode[];
}

export function TabelaMetricas({ titulo, colNome, linhas, extras = [] }: { titulo?: string; colNome: string; linhas: LinhaMetricas[]; extras?: string[] }) {
  return (
    <section className="overflow-x-auto rounded-lg bg-surface shadow-sm">
      {titulo && <h2 className="px-4 pt-4 text-sm font-semibold">{titulo}</h2>}
      <table className="w-full text-sm">
        <thead className="border-b border-border text-left text-xs text-text-muted">
          <tr>
            <th className="px-4 py-2 font-semibold">{colNome}</th>
            <th className="px-3 py-2 text-right font-semibold">Total</th>
            <th className="px-3 py-2 text-right font-semibold">No prazo</th>
            <th className="px-3 py-2 text-right font-semibold">Com atraso</th>
            <th className="px-3 py-2 text-right font-semibold">Vencidas</th>
            <th className="px-3 py-2 text-right font-semibold">A vencer</th>
            <th className="px-3 py-2 text-right font-semibold">Dispensadas</th>
            <th className="px-3 py-2 text-right font-semibold">Pontualidade</th>
            <th className="px-3 py-2 text-right font-semibold">Tempo entregue</th>
            {extras.map((e) => <th key={e} className="px-3 py-2 text-right font-semibold">{e}</th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.length === 0 && <tr><td colSpan={9 + extras.length} className="px-4 py-8 text-center text-text-muted">Sem demandas no período.</td></tr>}
          {linhas.map((l) => (
            <tr key={l.chave} className="border-b border-border last:border-0">
              <td className="px-4 py-2">{l.nome}</td>
              <td className="px-3 py-2 text-right tabular-nums">{l.total}</td>
              <td className="px-3 py-2 text-right tabular-nums text-success">{l.noPrazo}</td>
              <td className="px-3 py-2 text-right tabular-nums">{l.comAtraso}</td>
              <td className={`px-3 py-2 text-right tabular-nums ${l.vencidas ? "font-semibold text-danger" : ""}`}>{l.vencidas}</td>
              <td className="px-3 py-2 text-right tabular-nums">{l.abertas}</td>
              <td className="px-3 py-2 text-right tabular-nums">{l.dispensadas}</td>
              <td className="px-3 py-2 text-right tabular-nums font-semibold">{pct(l.pontualidade)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{horas(l.tempoMin)}</td>
              {(l.extra ?? []).map((x, i) => <td key={i} className="px-3 py-2 text-right tabular-nums">{x}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
