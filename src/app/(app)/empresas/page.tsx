import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarEmpresas, listarTags } from "@/data/empresas";
import { botaoClasses } from "@/components/ui/button";
import { Paginacao } from "@/components/ui/paginacao";
import { inputClasses } from "@/components/ui/field";
import { formatarDocumento } from "@/lib/formato";
import { BarraExclusao, BotaoModoExclusao, ListaComExclusao, SelecionarItem, SelecionarTodas } from "@/components/exclusao";
import { TIPO_EMPRESA } from "@/lib/exclusao";
import { excluirEmpresas } from "./actions";

export default async function EmpresasPage({ searchParams }: { searchParams: Promise<{ q?: string; p?: string; tag?: string; situacao?: string; inativas?: string }> }) {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  const sp = await searchParams;
  const { q = "", p = "1", tag = "" } = sp;
  const situacao = sp.inativas ? "inativas" : sp.situacao === "ativas" || sp.situacao === "inativas" ? sp.situacao : "todas";
  const [{ linhas, total }, tags] = await Promise.all([listarEmpresas(s, q, Number(p), 25, Number(tag) || undefined, situacao), listarTags(s)]);
  const podeExcluir = s.perm.empresas >= 2;
  return (
    <ListaComExclusao>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Empresas</h1>
        {s.perm.empresas >= 2 && (
          <div className="flex flex-wrap gap-2">
            <Link href="/empresas/relatorio" className={botaoClasses("secondary")}>Relatório</Link>
            <Link href="/empresas/bloqueios" className={botaoClasses("secondary")}>E-mails bloqueados</Link>
            {linhas.length > 0 && <BotaoModoExclusao rotulo="Excluir empresas" />}
            <Link href="/empresas/importar" className={botaoClasses("secondary")}><Upload className="size-4" aria-hidden /> Importar planilha</Link>
            <Link href="/empresas/nova" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Nova empresa</Link>
          </div>
        )}
      </div>
      <form method="get" className="flex gap-3">
        <input name="q" type="search" defaultValue={q} placeholder="Razão social, fantasia, apelido ou CNPJ" aria-label="Buscar empresa" className={`${inputClasses} max-w-sm`} />
        <select name="tag" defaultValue={tag} aria-label="Filtrar por tag" className={`${inputClasses} max-w-56`}>
          <option value="">Todas as tags</option>
          {tags.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
        <select name="situacao" defaultValue={situacao} aria-label="Situação" className={`${inputClasses} max-w-40`}>
          <option value="todas">Ativas e inativas</option>
          <option value="ativas">Só ativas</option>
          <option value="inativas">Só inativas</option>
        </select>
        <button className={botaoClasses("primary")}>Filtrar</button>
      </form>
      {podeExcluir && <BarraExclusao acao={excluirEmpresas} tipo={TIPO_EMPRESA} />}
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              {podeExcluir && <th className="hidden w-8 py-2 pl-4 group-data-[sel=true]:table-cell"><SelecionarTodas /></th>}
              <th className="px-4 py-2 font-semibold">Razão social [código] · Fantasia</th>
              <th className="px-4 py-2 font-semibold">CNPJ / CPF</th>
              <th className="px-4 py-2 font-semibold">Cidade · Grupo</th>
              <th className="px-4 py-2 font-semibold">Regime · Responsáveis</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-text-muted">Nenhuma empresa encontrada.</td></tr>
            )}
            {linhas.map((e) => (
              <tr key={e.id} className="border-b border-border align-top last:border-0 hover:bg-surface-hover">
                {podeExcluir && <td className="hidden py-2 pl-4 group-data-[sel=true]:table-cell"><SelecionarItem id={e.id} nome={e.razaoSocial} /></td>}
                <td className="px-4 py-2">
                  <Link href={`/empresas/${e.id}`} className="font-semibold text-link hover:underline">{e.razaoSocial}</Link>
                  <span className="text-xs text-text-muted"> [{e.codigoInterno ?? "—"}]</span>
                  {!e.ativa && <span className="ml-2 text-xs text-danger" title={e.motivoInativacao ?? undefined}>inativa{e.motivoInativacao ? `: ${e.motivoInativacao}` : ""}</span>}
                  <div className="text-xs text-text-muted">{e.nomeFantasia}{e.apelido ? ` · "${e.apelido}"` : ""}</div>
                  {e.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {e.tags.map((x) => <span key={x} className="rounded-pill bg-status-justificada-bg px-2 py-0.5 text-[11px] text-status-justificada-fg">{x}</span>)}
                    </div>
                  )}
                </td>
                <td className="px-4 py-2 tabular-nums">{formatarDocumento(e.cnpjCpf)}</td>
                <td className="px-4 py-2 text-xs">
                  {e.cidade ?? "—"}{e.uf ? ` [${e.uf}]` : ""}
                  <div className="text-text-muted">{e.grupo}</div>
                </td>
                <td className="px-4 py-2 text-xs">
                  {e.regime ?? "—"}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {e.responsaveis.map((r) => (
                      <span key={r.departamento} className="rounded-pill border border-border bg-surface-alt px-2 py-0.5">
                        {r.departamento} · {r.usuario}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginacao total={total} pagina={Number(p)} porPagina={25} href={(n) => `/empresas?q=${encodeURIComponent(q)}&tag=${tag}&situacao=${situacao}&p=${n}`} />
    </ListaComExclusao>
  );
}
