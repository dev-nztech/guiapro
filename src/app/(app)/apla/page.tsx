import Link from "next/link";
import { Users } from "lucide-react";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { apla } from "@/data/relatorios";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { horas, pct, reais } from "@/lib/apla";

function Cartao({ titulo, valor, dica, tom = "bg-surface" }: { titulo: string; valor: string; dica?: string; tom?: string }) {
  return (
    <div className={`rounded-lg p-4 shadow-sm ${tom}`}>
      <div className="text-xs font-semibold uppercase tracking-wide opacity-80">{titulo}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{valor}</div>
      {dica && <div className="text-xs opacity-80">{dica}</div>}
    </div>
  );
}

function Barra({ valor }: { valor: number | null }) {
  const p = Math.min(150, Math.round((valor ?? 0) * 100));
  const cor = p > 100 ? "bg-danger" : p > 85 ? "bg-warning" : "bg-success";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-28 overflow-hidden rounded-full bg-surface-hover"><div className={`h-full ${cor}`} style={{ width: `${Math.min(100, p)}%` }} /></div>
      <span className="text-xs tabular-nums">{pct(valor)}</span>
    </div>
  );
}

export default async function AplaPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const s = await exigirPermissao((p) => p.verHonorarios && p.relatorios);
  const { mes } = await searchParams;
  const ref = /^\d{4}-\d{2}$/.test(mes ?? "") ? mes! : hojeIso().slice(0, 7);
  const [ano, m] = ref.split("-").map(Number);
  const r = await apla(s, ano, m);
  const tt = r.totais;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Método APLA · produtividade e lucratividade</h1>
          <p className="text-sm text-text-muted">Demandas com prazo legal no mês ({r.diasUteis} dias úteis), tempo previsto das obrigações e custo de quem é responsável.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form method="get" className="flex items-center gap-2">
            <label htmlFor="mes" className="sr-only">Mês</label>
            <input id="mes" type="month" name="mes" defaultValue={ref} className={inputClasses} />
            <button className={botaoClasses("primary")}>Ver</button>
          </form>
          <Link href="/apla/colaboradores" className={botaoClasses("secondary")}><Users className="size-4" aria-hidden /> Custos dos colaboradores</Link>
        </div>
      </div>

      {(tt.semCusto > 0 || tt.semHonorario > 0) && (
        <p className="rounded-lg bg-status-pendente-bg p-3 text-sm text-status-pendente-fg">
          Dados incompletos: {tt.semCusto > 0 && <>{tt.semCusto} colaborador(es) sem custo (<Link href="/apla/colaboradores" className="underline">preencher</Link>)</>}
          {tt.semCusto > 0 && tt.semHonorario > 0 && " · "}
          {tt.semHonorario > 0 && <>{tt.semHonorario} empresa(s) sem honorário no cadastro</>}. Os números abaixo ficam subestimados.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Cartao titulo="Honorários do mês" valor={reais(tt.receita)} />
        <Cartao titulo="Folha cadastrada" valor={reais(tt.folha)} />
        <Cartao titulo="Custo do tempo alocado" valor={reais(tt.custoAlocado)} dica="tempo previsto × custo por minuto" />
        <Cartao titulo="Margem sobre o tempo" valor={reais(tt.margem)} tom={tt.margem < 0 ? "bg-status-atrasada-bg text-status-atrasada-fg" : "bg-status-entregue-bg text-status-entregue-fg"} />
        <Cartao titulo="Ocupação da equipe" valor={pct(tt.ocupacao)} dica={`${horas(tt.previsto)} de ${horas(tt.disponivel)}`} />
      </div>

      <section className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <h2 className="px-4 pt-4 text-sm font-semibold">Capacidade produtiva por colaborador</h2>
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Colaborador</th>
              <th className="px-3 py-2 text-right font-semibold">Demandas</th>
              <th className="px-3 py-2 text-right font-semibold">Tempo previsto</th>
              <th className="px-3 py-2 text-right font-semibold">Disponível</th>
              <th className="px-3 py-2 font-semibold">Ocupação</th>
              <th className="px-3 py-2 text-right font-semibold">Custo/hora</th>
            </tr>
          </thead>
          <tbody>
            {r.colaboradores.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2">{c.nome}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.demandas}</td>
                <td className="px-3 py-2 text-right tabular-nums">{horas(c.previsto)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{horas(c.disponivel)}</td>
                <td className="px-3 py-2"><Barra valor={c.ocupacao} /></td>
                <td className="px-3 py-2 text-right tabular-nums">{c.custoMin != null ? reais(Math.round(c.custoMin * 60)) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <h2 className="px-4 pt-4 text-sm font-semibold">Lucratividade por cliente (menos lucrativos primeiro)</h2>
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Empresa</th>
              <th className="px-3 py-2 text-right font-semibold">Honorário</th>
              <th className="px-3 py-2 text-right font-semibold">Tempo previsto</th>
              <th className="px-3 py-2 text-right font-semibold">Custo do tempo</th>
              <th className="px-3 py-2 text-right font-semibold">Margem</th>
              <th className="px-3 py-2 text-right font-semibold">Margem %</th>
            </tr>
          </thead>
          <tbody>
            {r.clientes.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-text-muted">Sem empresas ativas.</td></tr>}
            {r.clientes.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2"><Link href={`/empresas/${c.id}`} className="text-link hover:underline">{c.nome}</Link>{c.codigo ? <span className="text-xs text-text-muted"> [{c.codigo}]</span> : null}</td>
                <td className="px-3 py-2 text-right tabular-nums">{reais(c.honorario)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{horas(c.minutos)}{c.semCusto > 0 && <span className="text-xs text-warning" title="Parte do tempo é de quem não tem custo cadastrado"> *</span>}</td>
                <td className="px-3 py-2 text-right tabular-nums">{reais(c.custo)}</td>
                <td className={`px-3 py-2 text-right tabular-nums ${c.margem != null && c.margem < 0 ? "font-semibold text-danger" : ""}`}>{reais(c.margem)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{pct(c.margemPct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
