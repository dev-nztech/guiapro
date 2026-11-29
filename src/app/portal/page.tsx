import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { documentosDoCliente, exigirSessaoPortal } from "@/data/portal";
import { cobrancasAbertasDaEmpresa } from "@/lib/docs-servico";
import { solicitacoesDoContato, rotuloStatusSol } from "@/data/solicitacoes";
import { botaoClasses } from "@/components/ui/button";
import { competencia, dataCurta } from "@/lib/formato";
import { calendarioDoPortal, comunicadosDoPortal, hojeSP } from "@/data/comunicados";
import { addDias } from "@/lib/prazos";
import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { PesquisaNps } from "./nps";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function PortalInicio() {
  const s = await exigirSessaoPortal();
  const [docs, sols, cobrar] = await Promise.all([documentosDoCliente(s, 10), solicitacoesDoContato(s.empresaId, s.escritorioId), cobrancasAbertasDaEmpresa(s.escritorioId, s.empresaId)]);
  const abertas = sols.filter((x) => x.status !== "finalizada");
  const hoje = hojeSP();
  const [avisos, proximas] = await Promise.all([comunicadosDoPortal(s), calendarioDoPortal(s, hoje, addDias(hoje, 15))]);
  const destaque = avisos.filter((c) => c.fixado || !c.lido).slice(0, 3);
  // NPS: a cada 90 dias por contato, se o escritório deixou ligado e o cliente não pediu "agora não"
  const [[cfgNps], [ultimaNps]] = await Promise.all([
    db.select({ ativo: t.configuracoes.npsAtivo }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1),
    db.select({ em: t.npsRespostas.createdAt }).from(t.npsRespostas).where(eq(t.npsRespostas.contatoId, s.contatoId)).orderBy(desc(t.npsRespostas.id)).limit(1),
  ]);
  const adiado = (await cookies()).get(`nps_adiado_${s.contatoId}`);
  const mostrarNps = (cfgNps?.ativo ?? true) && !adiado && (!ultimaNps || Date.now() - ultimaNps.em.getTime() > 90 * 86_400_000);
  const aVencer = proximas.filter((x) => x.tipo !== "vencimento" || !x.entregue);
  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold">Olá, {s.nome.split(" ")[0]}</h1>
      {mostrarNps && <PesquisaNps escritorio={s.escritorio} />}
      {cobrar.length > 0 && (
        <Link href="/portal/enviar" className="block rounded-lg bg-status-pendente-bg p-4 text-sm text-status-pendente-fg shadow-sm hover:shadow-md">
          <strong>{cobrar.length} documento(s)</strong> aguardando envio para o escritório. Clique para enviar.
        </Link>
      )}

      {destaque.length > 0 && (
        <section className="space-y-2 rounded-lg bg-surface p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Comunicados</h2>
            <Link href="/portal/comunicados" className="text-sm text-link hover:underline">Ver todos</Link>
          </div>
          {destaque.map((c) => (
            <div key={c.id} className="text-sm">
              <Link href="/portal/comunicados" className="font-semibold text-link hover:underline">{c.fixado ? "📌 " : ""}{c.titulo}</Link>
              {!c.lido && <span className="ml-2 rounded-pill bg-status-pendente-bg px-2 py-0.5 text-[11px] text-status-pendente-fg">novo</span>}
              <p className="line-clamp-2 text-xs text-text-muted">{c.texto}</p>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-2 rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Próximos 15 dias</h2>
          <Link href="/portal/calendario" className="text-sm text-link hover:underline">Calendário</Link>
        </div>
        {aVencer.length === 0 ? (
          <p className="text-sm text-text-muted">Nenhum vencimento ou aviso nos próximos dias.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {aVencer.slice(0, 10).map((x, i) => (
              <li key={i} className="flex flex-wrap gap-3 py-1.5">
                <span className="w-16 tabular-nums">{dataCurta(x.data)}</span>
                <span>{x.titulo}</span>
                <span className="text-xs text-text-muted">{x.tipo === "vencimento" ? "vencimento" : x.tipo === "evento" ? "aviso do escritório" : "feriado"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Últimos documentos</h2>
          <Link href="/portal/documentos" className="text-sm text-link hover:underline">Ver todos</Link>
        </div>
        {docs.length === 0 ? (
          <p className="text-sm text-text-muted">Nenhum documento enviado ainda.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-2">
                <a href={`/api/portal/documentos/${d.id}`} className="inline-flex items-center gap-1 font-semibold text-link hover:underline">
                  <Download className="size-4" aria-hidden /> {d.obrigacao}
                </a>
                <span className="text-xs text-text-muted">{competencia(d.competencia, d.competenciaRef)} · {d.departamento}</span>
                {d.vencimento && <span className="text-xs">Vence {dataCurta(d.vencimento)}</span>}
                {!d.lidoEm && <span className="rounded-pill bg-status-pendente-bg px-2 py-0.5 text-[11px] text-status-pendente-fg">novo</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Solicitações</h2>
          <Link href="/portal/solicitacoes/nova" className={botaoClasses("primary", "sm")}><Plus className="size-4" aria-hidden /> Nova solicitação</Link>
        </div>
        {sols.length === 0 ? (
          <p className="text-sm text-text-muted">Precisa de algo do escritório? Abra uma solicitação.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {[...abertas, ...sols.filter((x) => x.status === "finalizada")].map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 py-2">
                <Link href={`/portal/solicitacoes/${x.id}`} className={`text-link hover:underline ${x.naoLida ? "font-semibold" : ""}`}>#{x.id} · {x.assunto}</Link>
                {x.naoLida && <span className="rounded-pill bg-danger px-1.5 py-0.5 text-[10px] text-on-danger">resposta nova</span>}
                <span className="text-xs text-text-muted">{rotuloStatusSol[x.status]}{x.departamento ? ` · ${x.departamento}` : ""} · {dataHora.format(x.updatedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
