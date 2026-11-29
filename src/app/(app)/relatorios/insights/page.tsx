import { exigirPermissao, hojeIso } from "@/data/sessao";
import { filtrosRel, insights } from "@/data/relatorios";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { listarObrigacoesAtivas } from "@/data/obrigacoes";
import { pct } from "@/lib/apla";
import { competencia } from "@/lib/formato";
import { CabecalhoRelatorio, FiltrosForm, qs } from "../filtros";
import { TabelaMetricas } from "../tabela";

type SP = Promise<Record<string, string | string[] | undefined>>;

function Cartao({ titulo, valor, tom = "bg-surface" }: { titulo: string; valor: string | number; tom?: string }) {
  return (
    <div className={`rounded-lg p-4 shadow-sm ${tom}`}>
      <div className="text-xs font-semibold uppercase tracking-wide opacity-80">{titulo}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums">{valor}</div>
    </div>
  );
}

export default async function InsightsPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.relatorios);
  const hoje = hojeIso();
  const f = filtrosRel(await searchParams, hoje);
  const [r, deptos, usuarios, obrigacoes] = await Promise.all([insights(s, f, hoje), listarDepartamentos(s), listarUsuariosAtivos(s), listarObrigacoesAtivas(s)]);
  const g = r.geral;
  return (
    <div className="space-y-4">
      <CabecalhoRelatorio titulo="Insights das entregas" descricao="Demandas com prazo legal no período." csv={`/api/relatorios/insights?${qs(f)}`} />
      <FiltrosForm f={f} deptos={deptos} usuarios={usuarios} obrigacoes={obrigacoes.map((o) => ({ id: o.id, nome: o.nome }))} />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Cartao titulo="Demandas" valor={g.total} />
        <Cartao titulo="No prazo" valor={g.noPrazo} tom="bg-status-entregue-bg text-status-entregue-fg" />
        <Cartao titulo="Com atraso" valor={g.comAtraso} tom="bg-status-pendente-bg text-status-pendente-fg" />
        <Cartao titulo="Vencidas em aberto" valor={g.vencidas} tom="bg-status-atrasada-bg text-status-atrasada-fg" />
        <Cartao titulo="Dispensadas" valor={g.dispensadas} tom="bg-status-dispensada-bg text-status-dispensada-fg" />
        <Cartao titulo="Pontualidade" valor={pct(g.pontualidade)} />
      </div>
      <TabelaMetricas titulo="Por mês do prazo" colNome="Mês" linhas={r.porMes.map((m) => ({ ...m, chave: m.mes, nome: competencia(`${m.mes}-01`) }))} />
      <TabelaMetricas titulo="Por obrigação" colNome="Obrigação" linhas={r.porObrigacao.map((o) => ({ ...o, chave: o.id, nome: o.nome }))} />
    </div>
  );
}
