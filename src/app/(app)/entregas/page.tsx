import Link from "next/link";
import { FileSpreadsheet, Mail, MailOpen, MessageSquare, Plus, Printer, Search, Send, Stamp } from "lucide-react";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { filtrosSalvos } from "@/data/filtros-salvos";
import { FiltrosSalvos } from "./filtros-salvos";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { listarDemandas, POR_PAGINA } from "@/data/demandas";
import { listarTags } from "@/data/empresas";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { filtrosDeParams, opcoesStatus, paramsDeObjeto } from "@/lib/filtros-entregas";
import { Paginacao } from "@/components/ui/paginacao";
import { LoteForm, MarcarTodas } from "./lote";
import { estaAtrasada } from "@/lib/prazos";
import { competencia, dataCurta, finalCnpj } from "@/lib/formato";
import { StatusBadge, type StatusVisual } from "@/components/ui/status-badge";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { AcoesLinha } from "./row-actions";
import { GerarDemandasButton } from "./gerar-button";
import { MenuMais } from "@/components/ui/menu-mais";
import { BotaoFiltrosMobile } from "@/components/ui/filtros-mobile";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function EntregasPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirSessao();
  const sp = await searchParams;
  const params = paramsDeObjeto(sp);
  const filtros = filtrosDeParams(params);
  const hoje = hojeIso();
  const [{ linhas, total, pagina }, tags, deptos, usuarios, meusFiltros, gruposObr, [cfg]] = await Promise.all([
    listarDemandas(s, filtros),
    listarTags(s),
    listarDepartamentos(s),
    s.perm.demandas === "proprias" && !s.perm.alterarPrazos ? Promise.resolve([]) : listarUsuariosAtivos(s),
    filtrosSalvos(s, "entregas"),
    db.select({ id: t.obrigacaoGrupos.id, nome: t.obrigacaoGrupos.nome }).from(t.obrigacaoGrupos).where(eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)).orderBy(t.obrigacaoGrupos.nome),
    db.select({ regra: t.configuracoes.envelopeRegra }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1),
  ]);
  // filtros escondidos no celular que estão em uso (o botão "Filtros" mostra a contagem)
  const extrasAtivos = [filtros.departamentoId, filtros.grupoObrigacaoId, filtros.responsavelId, filtros.tagId, filtros.legalDe, filtros.legalAte, filtros.tecDe, filtros.tecAte, filtros.compDe, filtros.compAte, filtros.entDe, filtros.entAte].filter(Boolean).length + (filtros.ordem && filtros.ordem !== "prazo_legal" ? 1 : 0);
  const consultaAtual = (() => { const u = new URLSearchParams(params); u.delete("p"); return u.toString(); })();
  const regraEnvelope = cfg?.regra ?? "algum";
  const linkPagina = (p: number) => {
    const u = new URLSearchParams(params);
    u.set("p", String(p));
    return `/entregas?${u}`;
  };
  const exportar = (() => {
    const u = new URLSearchParams(params);
    u.delete("p");
    return `/api/export/entregas?${u}`;
  })();
  const podeLote = filtros.status.includes("pendentes") || filtros.status.includes("justificadas");
  const aberta = (st: string) => st === "pendente" || st === "justificada";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Lista de entregas</h1>
        <MenuMais className="md:hidden">
          {s.perm.obrigacoes >= 3 && <Link href="/entregas/nova"><Plus className="size-4" aria-hidden /> Demanda avulsa</Link>}
          <Link href="/entregas/envios"><Send className="size-4" aria-hidden /> Guias enviadas</Link>
          <a href={exportar}><FileSpreadsheet className="size-4" aria-hidden /> Exportar para Excel</a>
          <Link href={`/entregas/relatorio?${consultaAtual}`}><Printer className="size-4" aria-hidden /> Relatório</Link>
          <Link href={`/entregas/protocolo?${consultaAtual}`}><Stamp className="size-4" aria-hidden /> Protocolo físico</Link>
        </MenuMais>
        <div className="hidden flex-wrap items-center gap-3 md:flex">
          <a href={exportar} className={botaoClasses("secondary")}>
            <FileSpreadsheet className="size-4" aria-hidden /> Exportar para Excel
          </a>
          <Link href={`/entregas/relatorio?${consultaAtual}`} className={botaoClasses("secondary")}><Printer className="size-4" aria-hidden /> Relatório</Link>
          <Link href={`/entregas/protocolo?${consultaAtual}`} className={botaoClasses("secondary")}><Stamp className="size-4" aria-hidden /> Protocolo físico</Link>
          <Link href="/entregas/envios" className={botaoClasses("secondary")}><Send className="size-4" aria-hidden /> Guias enviadas</Link>
          {s.perm.obrigacoes >= 3 && (
            <Link href="/entregas/nova" className={botaoClasses("secondary")}>
              <Plus className="size-4" aria-hidden /> Demanda avulsa
            </Link>
          )}
          {s.perm.obrigacoes >= 3 && <GerarDemandasButton />}
        </div>
        {/* celular: a ação principal à vista, o resto no menu "Mais" */}
        {s.perm.obrigacoes >= 3 && <div className="w-full md:hidden"><GerarDemandasButton /></div>}
      </div>

      <form className="space-y-3 rounded-lg bg-surface p-4 shadow-sm" method="get" data-filtros={extrasAtivos > 0 ? "aberto" : "fechado"}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-1 basis-full flex-col gap-1 md:min-w-64 md:basis-auto">
            <span className="sr-only">Buscar empresa ou obrigação</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-text-muted" aria-hidden />
              <input name="q" type="search" defaultValue={filtros.q} placeholder="Empresa, CNPJ, código ou obrigação" className={`${inputClasses} pl-9`} />
            </div>
          </label>
          <label data-filtro-extra className="flex flex-col gap-1 text-xs font-semibold">
            Ordenar por
            <select name="ordem" defaultValue={filtros.ordem} className={inputClasses}>
              <option value="prazo_legal">Prazo legal</option>
              <option value="prazo_tecnico">Prazo técnico</option>
              <option value="empresa">Empresa</option>
              <option value="obrigacao">Obrigação</option>
              <option value="competencia">Competência</option>
            </select>
          </label>
          <label data-filtro-extra className="flex flex-col gap-1 text-xs font-semibold">
            Departamento
            <select name="depto" defaultValue={filtros.departamentoId ?? ""} className={inputClasses}>
              <option value="">Todos</option>
              {deptos.map((d) => <option key={d.id} value={d.id}>{d.paiId ? `${deptos.find((x) => x.id === d.paiId)?.nome ?? ""} › ` : ""}{d.nome}</option>)}
            </select>
          </label>
          {gruposObr.length > 0 && (
            <label data-filtro-extra className="flex flex-col gap-1 text-xs font-semibold">
              Grupo de obrigações
              <select name="gobr" defaultValue={filtros.grupoObrigacaoId ?? ""} className={inputClasses}>
                <option value="">Todos</option>
                {gruposObr.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
              </select>
            </label>
          )}
          {usuarios.length > 0 && s.perm.demandas !== "proprias" && (
            <label data-filtro-extra className="flex flex-col gap-1 text-xs font-semibold">
              Responsável
              <select name="resp" defaultValue={filtros.responsavelId ?? ""} className={inputClasses}>
                <option value="">Todos</option>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </label>
          )}
          {tags.length > 0 && (
            <label data-filtro-extra className="flex flex-col gap-1 text-xs font-semibold">
              Tag
              <select name="tag" defaultValue={filtros.tagId ?? ""} className={inputClasses}>
                <option value="">Todas</option>
                {tags.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
            </label>
          )}
          <BotaoFiltrosMobile ativos={extrasAtivos} inicialAberto={extrasAtivos > 0} />
          <button className={botaoClasses("primary")}>Filtrar</button>
          <Link href="/entregas" className={botaoClasses("ghost")}>Limpar</Link>
        </div>
        <details data-filtro-extra open={Boolean(filtros.legalDe || filtros.legalAte || filtros.tecDe || filtros.tecAte || filtros.compDe || filtros.compAte || filtros.entDe || filtros.entAte)}>
          <summary className="cursor-pointer text-xs font-semibold text-text-muted">Filtros de data</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["Competência de", "compDe", "month", filtros.compDe],
                ["Competência até", "compAte", "month", filtros.compAte],
                ["Prazo técnico de", "tecDe", "date", filtros.tecDe],
                ["Prazo técnico até", "tecAte", "date", filtros.tecAte],
                ["Prazo legal de", "legalDe", "date", filtros.legalDe],
                ["Prazo legal até", "legalAte", "date", filtros.legalAte],
                ["Entregue/dispensada de", "entDe", "date", filtros.entDe],
                ["Entregue/dispensada até", "entAte", "date", filtros.entAte],
              ] as const
            ).map(([rotulo, nome, tipo, valor]) => (
              <label key={nome} className="flex flex-col gap-1 text-xs font-semibold">
                {rotulo}
                <input type={tipo} name={nome} defaultValue={valor} className={inputClasses} />
              </label>
            ))}
          </div>
        </details>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Status</legend>
          {opcoesStatus.map((o) => (
            <label key={o.valor} className={`flex items-center gap-2 rounded-md px-2 py-1 text-sm ${o.cor}`}>
              <input type="checkbox" name="status" value={o.valor} defaultChecked={filtros.status.includes(o.valor)} />
              {o.rotulo}
            </label>
          ))}
        </fieldset>
        <div data-filtro-extra><FiltrosSalvos filtros={meusFiltros} consultaAtual={consultaAtual} /></div>
      </form>

      {podeLote && <LoteForm podeDispensar={s.podeDispensar === "massa"} podeAlterar={s.perm.alterarPrazos} usuarios={usuarios} />}

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <caption className="sr-only">Demandas filtradas</caption>
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              {podeLote && (
                <th className="w-8 py-2 pl-4">
                  <MarcarTodas />
                </th>
              )}
              <th className="px-4 py-2 font-semibold">Obrigação / Empresa</th>
              <th className="px-4 py-2 font-semibold">Prazo técnico · Status</th>
              <th className="px-4 py-2 font-semibold">Depto · Responsável</th>
              <th className="px-4 py-2 font-semibold">Prazo legal · Competência</th>
              <th className="px-4 py-2 font-semibold">Protocolo</th>
              <th className="px-4 py-2 text-right font-semibold">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-text-muted">
                  Nenhuma demanda com esses filtros.{" "}
                  <Link href="/entregas" className="font-semibold text-link underline">Limpar filtros</Link>
                </td>
              </tr>
            )}
            {linhas.map((d) => {
              const visual: StatusVisual = estaAtrasada(d.status, d.prazoLegal, hoje) ? "atrasada" : (d.status as StatusVisual);
              return (
                <tr key={d.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                  {podeLote && (
                    <td className="py-2 pl-4">
                      {aberta(d.status) && (
                        <input type="checkbox" name="ids" value={d.id} form="lote" aria-label={`Selecionar ${d.obrigacao} – ${d.empresa}`} />
                      )}
                    </td>
                  )}
                  <td className="px-4 py-2">
                    <Link href={`/entregas/${d.id}`} className="font-semibold text-link hover:underline">{d.obrigacao}</Link>
                    <div className="text-xs text-text-muted">
                      {d.empresa} [{d.codigoInterno ?? "—"} | {finalCnpj(d.cnpjCpf)}]
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums">{dataCurta(d.prazoTecnico)}</span>
                      <StatusBadge status={visual} multa={d.passivelMulta} />
                    </div>
                  </td>
                  <td className="px-4 py-2 text-xs text-text-muted">
                    {d.departamento} · {d.responsavel ?? "sem responsável"}
                  </td>
                  <td className="px-4 py-2">
                    <div className="tabular-nums">{dataCurta(d.prazoLegal)}</div>
                    <div className="text-xs text-text-muted">{competencia(d.competencia, d.competenciaRef)}</div>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {d.protocolo ?? "—"}
                    {d.anexosEnviados > 0 && (() => {
                      const lido = regraEnvelope === "todos" ? d.anexosLidos >= d.anexosEnviados : d.anexosLidos > 0;
                      const txt = lido ? `Guia aberta pelo cliente (${d.anexosLidos} de ${d.anexosEnviados})` : `Guia enviada, ainda não aberta (${d.anexosLidos} de ${d.anexosEnviados})`;
                      return <span title={txt} aria-label={txt} className="ml-2 inline-flex align-middle">{lido ? <MailOpen className="size-3.5 text-success" aria-hidden /> : <Mail className="size-3.5 text-warning" aria-hidden />}</span>;
                    })()}
                    {Number(d.eventos) > 0 && (
                      <Link href={`/entregas/${d.id}`} className="ml-2 inline-flex items-center gap-1 text-text-muted hover:text-text" aria-label={`${d.eventos} movimentação(ões) no histórico`}>
                        <MessageSquare className="size-3" aria-hidden /> {d.eventos}
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {aberta(d.status) && (
                      <AcoesLinha
                        id={d.id}
                        descricao={`${d.obrigacao} – ${d.empresa}`}
                        exigirRobo={d.exigirRobo}
                        podeDispensar={s.podeDispensar === "sim" || s.podeDispensar === "massa"}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Paginacao total={total} pagina={pagina} porPagina={POR_PAGINA} href={linkPagina} />
    </div>
  );
}
