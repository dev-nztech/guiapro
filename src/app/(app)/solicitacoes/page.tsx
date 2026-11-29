import Link from "next/link";
import { FileSpreadsheet, MessageSquareText, Plus } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { filtrosSol, listarSolicitacoes, POR_PAGINA_SOL, rotuloStatusSol, STATUS_SOLICITACAO } from "@/data/solicitacoes";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { listarTags } from "@/data/empresas";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { Paginacao } from "@/components/ui/paginacao";
import { dataCurta } from "@/lib/formato";
import { StatusSolBadge } from "./status";
import { LoteSolicitacoes, MarcarTodasSol } from "./lote";

type SP = Promise<Record<string, string | string[] | undefined>>;
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function SolicitacoesPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.solicitacoes >= 1);
  const sp = await searchParams;
  const f = filtrosSol(sp);
  const [{ linhas, total, pagina }, deptos, usuarios, tags] = await Promise.all([listarSolicitacoes(s, f), listarDepartamentos(s), listarUsuariosAtivos(s), listarTags(s)]);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v ? [v] : []) params.append(k, x);
  const link = (n: number) => {
    const u = new URLSearchParams(params);
    u.set("p", String(n));
    return `/solicitacoes?${u}`;
  };
  const exportar = (() => {
    const u = new URLSearchParams(params);
    u.delete("p");
    return `/api/export/solicitacoes?${u}`;
  })();
  const lote = s.perm.solicitacoes >= 2;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Solicitações</h1>
        <div className="flex flex-wrap gap-2">
          <a href={exportar} className={botaoClasses("secondary")}><FileSpreadsheet className="size-4" aria-hidden /> Exportar</a>
          {s.perm.solicitacoes >= 2 && (
            <>
            <Link href="/solicitacoes/respostas" className={botaoClasses("secondary")}><MessageSquareText className="size-4" aria-hidden /> Respostas padrão</Link>
            <Link href="/solicitacoes/formularios" className={botaoClasses("secondary")}>Formulários do portal</Link>
            </>
          )}
          <Link href="/solicitacoes/nova" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Nova solicitação</Link>
        </div>
      </div>

      <form method="get" className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
            Buscar
            <input name="q" type="search" defaultValue={f.q} placeholder="Assunto, empresa ou nº" className={inputClasses} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Departamento
            <select name="depto" defaultValue={f.departamentoId ?? ""} className={inputClasses}>
              <option value="">Todos</option>
              {deptos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Responsável
            <select name="resp" defaultValue={f.responsavelId ?? ""} className={inputClasses}>
              <option value="">Todos</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </label>
          {tags.length > 0 && (
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Tag
              <select name="tag" defaultValue={f.tagId ?? ""} className={inputClasses}>
                <option value="">Todas</option>
                {tags.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Tipo
            <select name="origem" defaultValue={f.origem ?? ""} className={inputClasses}>
              <option value="">Todas</option>
              <option value="cliente">Com o cliente</option>
              <option value="interna">Internas</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Aberta de
            <input type="date" name="de" defaultValue={f.abertaDe} className={inputClasses} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            até
            <input type="date" name="ate" defaultValue={f.abertaAte} className={inputClasses} />
          </label>
          <button className={botaoClasses("primary")}>Filtrar</button>
          <Link href="/solicitacoes" className={botaoClasses("ghost")}>Limpar</Link>
        </div>
        <fieldset className="flex flex-wrap gap-2 text-sm">
          <legend className="sr-only">Status</legend>
          {STATUS_SOLICITACAO.map((st) => (
            <label key={st} className="flex items-center gap-2 rounded-md bg-surface-hover px-2 py-1">
              <input type="checkbox" name="status" value={st} defaultChecked={f.status.includes(st)} /> {rotuloStatusSol[st]}
            </label>
          ))}
          <label className="flex items-center gap-2 rounded-md bg-status-atrasada-bg px-2 py-1 text-status-atrasada-fg">
            <input type="checkbox" name="naoLidas" value="1" defaultChecked={f.naoLidas} /> Só não lidas
          </label>
        </fieldset>
      </form>

      {lote && <LoteSolicitacoes usuarios={usuarios} />}

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <caption className="sr-only">Solicitações</caption>
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              {lote && <th className="w-8 py-2 pl-4"><MarcarTodasSol /></th>}
              <th className="px-4 py-2 font-semibold">Nº · Assunto / Empresa</th>
              <th className="px-4 py-2 font-semibold">Status</th>
              <th className="px-4 py-2 font-semibold">Depto · Responsável</th>
              <th className="px-4 py-2 font-semibold">Prazo</th>
              <th className="px-4 py-2 font-semibold">Última atualização</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-text-muted">Nenhuma solicitação com esses filtros.</td></tr>
            )}
            {linhas.map((x) => (
              <tr key={x.id} className={`border-b border-border last:border-0 hover:bg-surface-hover ${x.naoLida ? "font-semibold" : ""}`}>
                {lote && (
                  <td className="py-2 pl-4"><input type="checkbox" name="ids" value={x.id} form="lote-sol" aria-label={`Selecionar solicitação ${x.id}`} /></td>
                )}
                <td className="px-4 py-2">
                  <Link href={`/solicitacoes/${x.id}`} className="text-link hover:underline">
                    #{x.id} · {x.assunto}
                  </Link>
                  {x.naoLida && <span className="ml-2 rounded-pill bg-danger px-1.5 py-0.5 text-[10px] text-on-danger">nova resposta</span>}
                  {Number(x.silenciada) > 0 && <span className="ml-2 text-xs" title="Silenciada por você" aria-label="Silenciada">🔕</span>}
                  <div className="text-xs font-normal text-text-muted">
                    {x.empresa ?? "Sem empresa"} · {x.origem === "cliente" ? "com o cliente" : "interna"}
                    {x.avaliacao ? ` · avaliação ${x.avaliacao}/5` : ""}
                  </div>
                </td>
                <td className="px-4 py-2"><StatusSolBadge status={x.status} /></td>
                <td className="px-4 py-2 text-xs font-normal">{x.departamento ?? "—"} · {x.responsavel ?? "sem responsável"}</td>
                <td className="px-4 py-2 text-xs font-normal tabular-nums">{dataCurta(x.prazo)}</td>
                <td className="px-4 py-2 text-xs font-normal tabular-nums">{dataHora.format(x.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginacao total={total} pagina={pagina} porPagina={POR_PAGINA_SOL} href={link} />
    </div>
  );
}
