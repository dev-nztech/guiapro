import Link from "next/link";
import { Download, FileSpreadsheet, Layers } from "lucide-react";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { contadoresDocs, filtrosDocs, listarCobrancas, listarMatrizes, POR_PAGINA_DOCS, rotuloStatusCob, STATUS_COBRANCA, type StatusCobranca } from "@/data/documentos";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { Paginacao } from "@/components/ui/paginacao";
import { dataCurta } from "@/lib/formato";
import { rotuloComp } from "@/lib/docs-servico";
import { AnalisarDoc, BotoesRotina, LinkEnvio, LoteDocs, MarcarTodosDocs } from "./client";

type SP = Promise<Record<string, string | string[] | undefined>>;

const cores: Record<StatusCobranca | "vencido", string> = {
  pendente: "bg-status-pendente-bg text-status-pendente-fg",
  vencido: "bg-status-atrasada-bg text-status-atrasada-fg",
  recebido: "bg-status-justificada-bg text-status-justificada-fg",
  recusado: "bg-status-atrasada-bg text-status-atrasada-fg",
  validado: "bg-status-entregue-bg text-status-entregue-fg",
  dispensado: "bg-status-dispensada-bg text-status-dispensada-fg",
};

export default async function DocumentosPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.documentos >= 1);
  const sp = await searchParams;
  const f = filtrosDocs(sp);
  const hoje = hojeIso();
  const [{ linhas, total, pagina }, c, matrizes] = await Promise.all([listarCobrancas(s, f, hoje), contadoresDocs(s, hoje), listarMatrizes(s)]);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v ? [v] : []) params.append(k, x);
  const link = (n: number) => {
    const u = new URLSearchParams(params);
    u.set("p", String(n));
    return `/documentos?${u}`;
  };
  const exportar = (() => {
    const u = new URLSearchParams(params);
    u.delete("p");
    return `/api/export/documentos?${u}`;
  })();
  const gestor = s.perm.documentos >= 2;
  const cards: { k: StatusCobranca | "vencido"; v: number; href: string }[] = [
    { k: "pendente", v: c.pendente, href: "/documentos?status=pendente" },
    { k: "vencido", v: c.vencido, href: "/documentos?vencidos=1&status=pendente&status=recusado" },
    { k: "recebido", v: c.recebido, href: "/documentos?status=recebido" },
    { k: "recusado", v: c.recusado, href: "/documentos?status=recusado" },
    { k: "validado", v: c.validado, href: "/documentos?status=validado" },
    { k: "dispensado", v: c.dispensado, href: "/documentos?status=dispensado" },
  ];
  let empresaAnterior = -1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">AC Docs · cobrança de documentos</h1>
        <div className="flex flex-wrap gap-2">
          <a href={exportar} className={botaoClasses("secondary")}><FileSpreadsheet className="size-4" aria-hidden /> Exportar</a>
          {gestor && <Link href="/documentos/matrizes" className={botaoClasses("secondary")}><Layers className="size-4" aria-hidden /> Matrizes</Link>}
        </div>
      </div>
      {gestor && <BotoesRotina />}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((x) => (
          <Link key={x.k} href={x.href} className={`rounded-lg p-4 shadow-sm hover:shadow-md ${cores[x.k]}`}>
            <div className="text-xs font-semibold uppercase tracking-wide opacity-80">{x.k === "vencido" ? "Vencidos" : rotuloStatusCob[x.k]}</div>
            <div className="mt-1 text-3xl font-semibold tabular-nums">{x.v}</div>
          </Link>
        ))}
      </div>

      <form method="get" className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
            Empresa
            <input name="q" type="search" defaultValue={f.q} placeholder="Razão social" className={inputClasses} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Matriz
            <select name="matriz" defaultValue={f.matrizId ?? ""} className={inputClasses}>
              <option value="">Todas</option>
              {matrizes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Competência
            <input type="month" name="comp" defaultValue={f.competencia} className={inputClasses} />
          </label>
          <button className={botaoClasses("primary")}>Filtrar</button>
          <Link href="/documentos" className={botaoClasses("ghost")}>Limpar</Link>
        </div>
        <fieldset className="flex flex-wrap gap-2 text-sm">
          <legend className="sr-only">Status</legend>
          {STATUS_COBRANCA.map((st) => (
            <label key={st} className="flex items-center gap-2 rounded-md bg-surface-hover px-2 py-1">
              <input type="checkbox" name="status" value={st} defaultChecked={f.status.includes(st)} /> {rotuloStatusCob[st]}
            </label>
          ))}
          <label className="flex items-center gap-2 rounded-md bg-status-atrasada-bg px-2 py-1 text-status-atrasada-fg">
            <input type="checkbox" name="vencidos" value="1" defaultChecked={f.vencidos} /> Só vencidos
          </label>
        </fieldset>
      </form>

      {gestor && <LoteDocs />}

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <caption className="sr-only">Documentos cobrados</caption>
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              {gestor && <th className="w-8 py-2 pl-4"><MarcarTodosDocs /></th>}
              <th className="px-4 py-2 font-semibold">Documento</th>
              <th className="px-4 py-2 font-semibold">Competência</th>
              <th className="px-4 py-2 font-semibold">Até</th>
              <th className="px-4 py-2 font-semibold">Situação</th>
              <th className="px-4 py-2 font-semibold">Arquivos</th>
              <th className="px-4 py-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-text-muted">
                  Nada com esses filtros.{gestor && matrizes.length === 0 ? " Comece criando uma matriz de documentos." : ""}
                </td>
              </tr>
            )}
            {linhas.map((d) => {
              const vencido = (d.status === "pendente" || d.status === "recusado") && d.vencimento < hoje;
              const cabecalho = d.empresaId !== empresaAnterior;
              empresaAnterior = d.empresaId;
              return [
                cabecalho && (
                  <tr key={`e${d.empresaId}-${d.id}`} className="border-b border-border bg-surface-hover">
                    <td colSpan={gestor ? 7 : 6} className="px-4 py-1.5 text-xs font-semibold">
                      <span className="mr-3">{d.empresa}</span>
                      {gestor && <LinkEnvio empresaId={d.empresaId} />}
                    </td>
                  </tr>
                ),
                <tr key={d.id} className="border-b border-border last:border-0">
                  {gestor && <td className="py-2 pl-4"><input type="checkbox" name="ids" value={d.id} form="lote-docs" aria-label={`Selecionar ${d.nome}`} /></td>}
                  <td className="px-4 py-2">
                    {d.nome}
                    <div className="text-xs text-text-muted">{d.matriz ?? ""}</div>
                  </td>
                  <td className="px-4 py-2 text-xs">{rotuloComp(d.competencia)}</td>
                  <td className={`px-4 py-2 text-xs tabular-nums ${vencido ? "font-semibold text-danger" : ""}`}>{dataCurta(d.vencimento)}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex rounded-pill px-2 py-0.5 text-xs font-semibold ${cores[vencido ? "vencido" : d.status]}`}>{vencido ? "Vencido" : rotuloStatusCob[d.status]}</span>
                    {d.motivo && <div className="text-xs text-text-muted">{d.motivo}</div>}
                    {d.lembreteEm && <div className="text-[11px] text-text-muted">lembrado em {dataCurta(d.lembreteEm.toISOString().slice(0, 10))}</div>}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {d.arquivos.map((a) => (
                      <a key={a.id} href={`/api/doc-arquivos/${a.id}`} className="flex items-center gap-1 text-link hover:underline"><Download className="size-3" aria-hidden /> {a.nome}</a>
                    ))}
                  </td>
                  <td className="px-4 py-2"><AnalisarDoc id={d.id} status={d.status} /></td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <Paginacao total={total} pagina={pagina} porPagina={POR_PAGINA_DOCS} href={link} />
    </div>
  );
}
