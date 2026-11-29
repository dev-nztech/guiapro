import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { FileSpreadsheet } from "lucide-react";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { filtrosRelEmp, relatorioEmpresas } from "@/data/relatorio-empresas";
import { listarRegimes, listarUsuariosAtivos } from "@/data/cadastros";
import { listarTags } from "@/data/empresas";
import { paramsDeObjeto } from "@/lib/filtros-entregas";
import { dataCurta, formatarDocumento } from "@/lib/formato";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";

export const metadata = { title: "Relatório de empresas" };

export default async function RelatorioEmpresas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  const params = paramsDeObjeto(await searchParams);
  const f = filtrosRelEmp(params);
  const [linhas, regimes, usuarios, tags, grupos, obrigacoes] = await Promise.all([
    relatorioEmpresas(s, f),
    listarRegimes(s),
    listarUsuariosAtivos(s),
    listarTags(s),
    db.selectDistinct({ g: t.empresas.grupo }).from(t.empresas).where(eq(t.empresas.escritorioId, s.escritorioId)).orderBy(asc(t.empresas.grupo)),
    db.select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome }).from(t.obrigacoes).where(eq(t.obrigacoes.escritorioId, s.escritorioId)).orderBy(asc(t.obrigacoes.nome)),
  ]);
  const sel = (nome: string, rot: string, valor: string | number | undefined, opcoes: { v: string | number; r: string }[]) => (
    <label className="flex flex-col gap-1 text-xs font-semibold">{rot}
      <select name={nome} defaultValue={valor ?? ""} className={inputClasses}>
        <option value="">Todos</option>
        {opcoes.map((o) => <option key={o.v} value={o.v}>{o.r}</option>)}
      </select>
    </label>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/empresas" className="text-sm text-link hover:underline">‹ Empresas</Link>
          <h1 className="text-lg font-semibold">Relatório de empresas ({linhas.length})</h1>
        </div>
        <a href={`/api/export/empresas?${params}`} className={botaoClasses("secondary")}><FileSpreadsheet className="size-4" aria-hidden /> Exportar CSV</a>
      </div>
      <form className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm">
        <label className="flex flex-col gap-1 text-xs font-semibold">Situação
          <select name="situacao" defaultValue={f.situacao} className={inputClasses}>
            <option value="todas">Todas</option><option value="ativas">Ativas</option><option value="inativas">Inativas</option>
          </select>
        </label>
        {sel("regime", "Regime", f.regimeId, regimes.map((r) => ({ v: r.id, r: r.nome })))}
        {sel("grupo", "Grupo", f.grupo, grupos.map((g) => ({ v: g.g, r: g.g })))}
        {sel("resp", "Responsável", f.responsavelId, usuarios.map((u) => ({ v: u.id, r: u.nome })))}
        {tags.length > 0 && sel("tag", "Tag", f.tagId, tags.map((x) => ({ v: x.id, r: x.nome })))}
        {sel("obrigacao", "Com a obrigação", f.obrigacaoId, obrigacoes.map((o) => ({ v: o.id, r: o.nome })))}
        <button className={botaoClasses("primary")}>Filtrar</button>
      </form>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr><th className="px-3 py-2">Empresa</th><th className="px-3 py-2">CNPJ/CPF</th><th className="px-3 py-2">Regime · Grupo</th><th className="px-3 py-2">Responsáveis</th><th className="px-3 py-2">Obrig.</th><th className="px-3 py-2">Cliente desde</th></tr>
          </thead>
          <tbody>
            {linhas.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-text-muted">Nenhuma empresa com esses filtros.</td></tr>}
            {linhas.map((e) => (
              <tr key={e.id} className="border-b border-border align-top last:border-0">
                <td className="px-3 py-2"><Link href={`/empresas/${e.id}`} className="font-semibold text-link hover:underline">{e.razaoSocial}</Link>{!e.ativa && <span className="ml-1 text-xs text-danger">inativa</span>}<div className="text-xs text-text-muted">{[e.codigo && `[${e.codigo}]`, e.apelido, e.cidade && `${e.cidade}/${e.uf ?? ""}`].filter(Boolean).join(" · ")}</div></td>
                <td className="px-3 py-2 tabular-nums">{formatarDocumento(e.cnpjCpf)}</td>
                <td className="px-3 py-2">{e.regime ?? "—"}<div className="text-xs text-text-muted">{e.grupo}</div></td>
                <td className="px-3 py-2 text-xs">{e.responsaveis ?? "—"}</td>
                <td className="px-3 py-2 tabular-nums">{Number(e.obrigacoes)}</td>
                <td className="px-3 py-2">{dataCurta(e.clienteDesde)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
