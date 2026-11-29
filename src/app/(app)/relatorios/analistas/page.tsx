import { exigirPermissao, hojeIso } from "@/data/sessao";
import { filtrosRel, performanceAnalistas } from "@/data/relatorios";
import { listarDepartamentos } from "@/data/cadastros";
import { CabecalhoRelatorio, FiltrosForm, qs } from "../filtros";
import { TabelaMetricas } from "../tabela";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function AnalistasPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.relatorios);
  const hoje = hojeIso();
  const f = filtrosRel(await searchParams, hoje);
  const [linhas, deptos] = await Promise.all([performanceAnalistas(s, f, hoje), listarDepartamentos(s)]);
  return (
    <div className="space-y-4">
      <CabecalhoRelatorio titulo="Performance por analista" descricao="Entregas pelo prazo legal no período; passos e solicitações pela data de conclusão." csv={`/api/relatorios/analistas?${qs(f)}`} />
      <FiltrosForm f={f} deptos={deptos} />
      <TabelaMetricas
        colNome="Responsável"
        extras={["Passos de processos", "Solicitações finalizadas", "Avaliação média"]}
        linhas={linhas.map((l) => ({
          ...l,
          chave: l.id ?? "sem",
          nome: l.nome ?? <span className="text-text-muted">Sem responsável</span>,
          extra: [l.passos, l.solicitacoes, l.avaliacao != null ? l.avaliacao.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "—"],
        }))}
      />
    </div>
  );
}
