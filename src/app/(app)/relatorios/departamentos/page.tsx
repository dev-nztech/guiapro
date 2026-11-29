import { exigirPermissao, hojeIso } from "@/data/sessao";
import { filtrosRel, performanceDepartamentos } from "@/data/relatorios";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { CabecalhoRelatorio, FiltrosForm, qs } from "../filtros";
import { TabelaMetricas } from "../tabela";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function DepartamentosRelPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.relatorios);
  const hoje = hojeIso();
  const f = filtrosRel(await searchParams, hoje);
  const [linhas, usuarios] = await Promise.all([performanceDepartamentos(s, f, hoje), listarUsuariosAtivos(s)]);
  return (
    <div className="space-y-4">
      <CabecalhoRelatorio titulo="Performance por departamento" descricao="Demandas com prazo legal no período." csv={`/api/relatorios/departamentos?${qs(f)}`} />
      <FiltrosForm f={f} usuarios={usuarios} />
      <TabelaMetricas colNome="Departamento" linhas={linhas.map((l) => ({ ...l, chave: l.id, nome: l.nome }))} />
    </div>
  );
}
