import Link from "next/link";
import { FileSpreadsheet, Layers, Plus, Repeat } from "lucide-react";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { listarModelos, listarProcessos, POR_PAGINA_PROC, rotuloStatusProcesso } from "@/data/processos";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { Paginacao } from "@/components/ui/paginacao";
import { dataCurta } from "@/lib/formato";
import { Progresso, StatusProcessoBadge } from "./status";
import { filtrosProcessos, STATUS_PROCESSO as TODOS } from "@/lib/filtros-processos";
import { LoteProcessos, MarcarTodosProc } from "./lote";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ProcessosPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.processos >= 1);
  const sp = await searchParams;
  const f = filtrosProcessos(sp);
  const hoje = hojeIso();
  const [{ linhas, total, pagina }, usuarios, modelos] = await Promise.all([listarProcessos(s, f, hoje), listarUsuariosAtivos(s), listarModelos(s)]);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v ? [v] : []) params.append(k, x);
  const link = (n: number) => {
    const u = new URLSearchParams(params);
    u.set("p", String(n));
    return `/processos?${u}`;
  };
  const exportar = (() => {
    const u = new URLSearchParams(params);
    u.delete("p");
    return `/api/export/processos?${u}`;
  })();
  const lote = s.perm.processos >= 2;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Gestão de processos</h1>
        <div className="flex flex-wrap gap-2">
          <a href={exportar} className={botaoClasses("secondary")}><FileSpreadsheet className="size-4" aria-hidden /> Exportar</a>
          {s.perm.processos >= 3 && (
            <>
              <Link href="/processos/modelos" className={botaoClasses("secondary")}><Layers className="size-4" aria-hidden /> Modelos</Link>
              <Link href="/processos/recorrentes" className={botaoClasses("secondary")}><Repeat className="size-4" aria-hidden /> Recorrentes</Link>
            </>
          )}
          {s.perm.processos >= 2 && (
            <Link href="/processos/novo" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Novo processo</Link>
          )}
        </div>
      </div>

      <form method="get" className="space-y-3 rounded-lg bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
            Buscar
            <input name="q" type="search" defaultValue={f.q} placeholder="Empresa, CNPJ ou processo" className={inputClasses} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Modelo
            <select name="modelo" defaultValue={f.modeloId ?? ""} className={inputClasses}>
              <option value="">Todos</option>
              {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Gestor
            <select name="gestor" defaultValue={f.gestorId ?? ""} className={inputClasses}>
              <option value="">Todos</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Com passo pendente de
            <select name="resp" defaultValue={f.responsavelId ?? ""} className={inputClasses}>
              <option value="">Qualquer um</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </label>
          <button className={botaoClasses("primary")}>Filtrar</button>
          <Link href="/processos" className={botaoClasses("ghost")}>Limpar</Link>
        </div>
        <fieldset className="flex flex-wrap gap-2 text-sm">
          <legend className="sr-only">Status</legend>
          {TODOS.map((st) => (
            <label key={st} className="flex items-center gap-2 rounded-md bg-surface-hover px-2 py-1">
              <input type="checkbox" name="status" value={st} defaultChecked={f.status.includes(st)} /> {rotuloStatusProcesso[st]}
            </label>
          ))}
          <label className="flex items-center gap-2 rounded-md bg-status-atrasada-bg px-2 py-1 text-status-atrasada-fg">
            <input type="checkbox" name="atrasados" value="1" defaultChecked={f.atrasados} /> Só atrasados
          </label>
        </fieldset>
      </form>

      {lote && <LoteProcessos podeExcluir={s.perm.processos >= 3} usuarios={usuarios} />}

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <caption className="sr-only">Processos</caption>
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              {lote && <th className="w-8 py-2 pl-4"><MarcarTodosProc /></th>}
              <th className="px-4 py-2 font-semibold">Processo / Empresa</th>
              <th className="px-4 py-2 font-semibold">Status</th>
              <th className="px-4 py-2 font-semibold">Progresso</th>
              <th className="px-4 py-2 font-semibold">Próximo passo</th>
              <th className="px-4 py-2 font-semibold">Gestor</th>
              <th className="px-4 py-2 font-semibold">Início · Previsão</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-text-muted">
                  Nenhum processo com esses filtros.{" "}
                  {s.perm.processos >= 2 && <Link href="/processos/novo" className="font-semibold text-link underline">Iniciar um processo</Link>}
                </td>
              </tr>
            )}
            {linhas.map((p) => {
              const atrasado = p.status === "em_andamento" && p.previsao < hoje;
              const passoAtrasado = p.proximoPrazo && p.proximoPrazo < hoje;
              return (
                <tr key={p.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                  {lote && (
                    <td className="py-2 pl-4">
                      <input type="checkbox" name="ids" value={p.id} form="lote-proc" aria-label={`Selecionar ${p.nome} – ${p.empresa}`} />
                    </td>
                  )}
                  <td className="px-4 py-2">
                    <Link href={`/processos/${p.id}`} className="font-semibold text-link hover:underline">{p.nome}</Link>
                    <div className="text-xs text-text-muted">{p.empresa}{p.codigoInterno ? ` [${p.codigoInterno}]` : ""}</div>
                  </td>
                  <td className="px-4 py-2"><StatusProcessoBadge status={p.status} atrasado={atrasado} /></td>
                  <td className="px-4 py-2"><Progresso feitos={p.passosFeitos} total={p.totalPassos} /></td>
                  <td className="px-4 py-2 text-xs">
                    {p.proximoPasso ? (
                      <>
                        <div>{p.proximoPasso}</div>
                        <div className={passoAtrasado ? "font-semibold text-danger" : "text-text-muted"}>
                          {p.proximoResp ?? "sem responsável"}{p.proximoPrazo ? ` · ${dataCurta(p.proximoPrazo)}` : ""}
                        </div>
                      </>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs">{p.gestor ?? "—"}</td>
                  <td className="px-4 py-2 text-xs tabular-nums">
                    {dataCurta(p.iniciadoEm)} · <span className={atrasado ? "font-semibold text-danger" : ""}>{dataCurta(p.previsao)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Paginacao total={total} pagina={pagina} porPagina={POR_PAGINA_PROC} href={link} />
    </div>
  );
}
