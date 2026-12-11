import Link from "next/link";
import { Building2, Layers, Plus, Upload } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarObrigacoes } from "@/data/obrigacoes";
import { botaoClasses } from "@/components/ui/button";
import { Paginacao } from "@/components/ui/paginacao";
import { inputClasses } from "@/components/ui/field";
import type { RegraMes } from "@/lib/prazos";
import { eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { BarraExclusao, BotaoModoExclusao, ListaComExclusao, SelecionarItem, SelecionarTodas } from "@/components/exclusao";
import { TIPO_OBRIGACAO } from "@/lib/exclusao";
import { excluirObrigacoes } from "./actions";

const abrev = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
function resumo(r: RegraMes) {
  if (r.tipo === "nao_tem") return null;
  if (r.tipo === "ultimo_dia_util") return "últ. útil";
  return r.tipo === "dia_util" ? `${r.dia}º útil` : `dia ${r.dia}`;
}

export default async function ObrigacoesPage({ searchParams }: { searchParams: Promise<{ q?: string; p?: string; grupo?: string }> }) {
  const s = await exigirPermissao((p) => p.obrigacoes >= 1);
  const { q = "", p = "1", grupo = "" } = await searchParams;
  const [{ linhas, total }, grupos] = await Promise.all([
    listarObrigacoes(s, q, Number(p), 25, Number(grupo) || undefined),
    db.select({ id: t.obrigacaoGrupos.id, nome: t.obrigacaoGrupos.nome, n: sql<number>`(SELECT COUNT(*) FROM obrigacoes o WHERE o.grupo_id = ${t.obrigacaoGrupos.id})` }).from(t.obrigacaoGrupos).where(eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)).orderBy(t.obrigacaoGrupos.nome),
  ]);
  const podeExcluir = s.perm.obrigacoes >= 4;
  return (
    <ListaComExclusao>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Obrigações</h1>
        <div className="flex flex-wrap gap-2">
          {s.perm.obrigacoes >= 2 && (
            <Link href="/obrigacoes/alocar" className={botaoClasses("secondary")}><Building2 className="size-4" aria-hidden /> Alocar em empresas</Link>
          )}
          {s.perm.obrigacoes >= 4 && (
            <>
              {linhas.length > 0 && <BotaoModoExclusao rotulo="Excluir obrigações" />}
              <Link href="/obrigacoes/importar" className={botaoClasses("secondary")}><Upload className="size-4" aria-hidden /> Importar</Link>
              <Link href="/obrigacoes/nova" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Nova obrigação</Link>
            </>
          )}
        </div>
      </div>
      <form method="get" className="flex gap-3">
        <input name="q" type="search" defaultValue={q} placeholder="Buscar obrigação" aria-label="Buscar obrigação" className={`${inputClasses} max-w-sm`} />
        {grupos.length > 0 && (
          <select name="grupo" defaultValue={grupo} aria-label="Grupo" className={`${inputClasses} max-w-56`}>
            <option value="">Todos os grupos</option>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </select>
        )}
        <button className={botaoClasses("primary")}>Filtrar</button>
        {s.perm.obrigacoes >= 4 && (
          <Link href="/grupos#obrigacoes" className={`${botaoClasses("ghost")} ml-auto`}><Layers className="size-4" aria-hidden /> Grupos de obrigações ({grupos.length})</Link>
        )}
      </form>
      {podeExcluir && <BarraExclusao acao={excluirObrigacoes} tipo={TIPO_OBRIGACAO} />}
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              {podeExcluir && <th className="hidden w-8 py-2 pl-4 group-data-[sel=true]:table-cell"><SelecionarTodas /></th>}
              <th className="px-4 py-2 font-semibold">Obrigação · Departamento</th>
              <th className="px-4 py-2 font-semibold">Prazos</th>
              <th className="px-4 py-2 font-semibold">Multa</th>
              <th className="px-4 py-2 font-semibold">Aviso</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-text-muted">Nenhuma obrigação cadastrada ainda.</td></tr>
            )}
            {linhas.map((o) => (
              <tr key={o.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                {podeExcluir && <td className="hidden py-2 pl-4 group-data-[sel=true]:table-cell"><SelecionarItem id={o.id} nome={o.nome} /></td>}
                <td className="px-4 py-2">
                  <Link href={`/obrigacoes/${o.id}`} className="font-semibold text-link hover:underline">{o.nome}</Link>
                  {!o.ativa && <span className="ml-2 text-xs text-text-muted">(inativa)</span>}
                  <div className="text-xs text-text-muted">
                    {o.departamento}{o.grupo ? ` · ${o.grupo}` : ""}{o.tipo === "tarefa_agendada" ? " · tarefa agendada" : ""} ·{" "}
                    <Link href={`/empresas/relatorio?obrigacao=${o.id}`} className="text-link hover:underline">{Number(o.empresas)} empresa(s)</Link>
                  </div>
                </td>
                <td className="px-4 py-2 font-mono text-xs text-text-muted">
                  {o.prazos.map((r, i) => (resumo(r) ? `${abrev[i]}: ${resumo(r)}` : null)).filter(Boolean).join(" · ") || "sem prazos"}
                </td>
                <td className="px-4 py-2">{o.passivelMulta ? "Sim" : "Não"}</td>
                <td className="px-4 py-2 text-xs">{o.lembrarDiasAntes} dia(s) antes</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginacao total={total} pagina={Number(p)} porPagina={25} href={(n) => `/obrigacoes?q=${encodeURIComponent(q)}&grupo=${grupo}&p=${n}`} />
    </ListaComExclusao>
  );
}
