import Link from "next/link";
import { CalendarRange, ArrowUpRight } from "lucide-react";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { indicadores } from "@/data/painel";
import { contarPassosPendentes } from "@/data/processos";
import { contarNaoLidas } from "@/data/solicitacoes";
import { resumoCertificados } from "@/data/certificados";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { filtrosSalvos } from "@/data/filtros-salvos";
import { listarDemandas } from "@/data/demandas";
import { filtrosDeParams } from "@/lib/filtros-entregas";
import { Personalizar } from "./personalizar";
import { addDias } from "@/lib/prazos";
import { botaoClasses } from "@/components/ui/button";

function Card({ titulo, valor, href, tom }: { titulo: string; valor: number; href: string; tom: string }) {
  return (
    <Link href={href} className="group flex min-h-32 flex-col justify-between gap-4 rounded-xl bg-surface p-5 shadow-sm transition-[box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium leading-snug text-text-muted">{titulo}</span>
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tom}`} aria-hidden>
          <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-px group-hover:-translate-y-px" />
        </span>
      </div>
      <div className="text-[34px] font-bold leading-none tracking-[-0.02em] tabular-nums md:text-[40px]">{valor}</div>
    </Link>
  );
}

function Tabela({ titulo, linhas, filtro }: { titulo: string; linhas: { id: number | null; nome: string | null; atrasadas: number; semana: number; entreguesMes: number }[]; filtro: string }) {
  return (
    <section className="overflow-x-auto rounded-lg bg-surface shadow-sm">
      <h2 className="px-4 pt-4 text-sm font-semibold">{titulo}</h2>
      <table className="w-full text-sm">
        <thead className="border-b border-border text-left text-xs text-text-muted">
          <tr>
            <th className="px-4 py-2 font-semibold">Nome</th>
            <th className="px-4 py-2 text-right font-semibold">Atrasadas</th>
            <th className="px-4 py-2 text-right font-semibold">Vencem em 7 dias</th>
            <th className="px-4 py-2 text-right font-semibold">Entregues no mês</th>
          </tr>
        </thead>
        <tbody>
          {linhas.length === 0 && (
            <tr><td colSpan={4} className="px-4 py-6 text-center text-text-muted">Sem demandas.</td></tr>
          )}
          {linhas.map((l) => (
            <tr key={l.id ?? "sem"} className="border-b border-border last:border-0">
              <td className="px-4 py-2">
                {l.id ? <Link className="text-link hover:underline" href={`/entregas?${filtro}=${l.id}`}>{l.nome}</Link> : <span className="text-text-muted">Sem responsável</span>}
              </td>
              <td className={`px-4 py-2 text-right tabular-nums ${l.atrasadas ? "font-semibold text-danger" : ""}`}>{l.atrasadas}</td>
              <td className="px-4 py-2 text-right tabular-nums">{l.semana}</td>
              <td className="px-4 py-2 text-right tabular-nums">{l.entreguesMes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function PainelPage() {
  const s = await exigirSessao();
  const hoje = hojeIso();
  const [{ contadores: c, porResponsavel, porDepartamento }, passos, solNovas, certs] = await Promise.all([
    indicadores(s, hoje),
    s.perm.processos >= 1 ? contarPassosPendentes(s, hoje) : Promise.resolve(null),
    contarNaoLidas(s),
    s.perm.empresas >= 1 ? resumoCertificados(s) : Promise.resolve(null),
  ]);
  const temCert = Boolean(certs && (certs.vencidos > 0 || certs.aVencer > 0));
  const [[u], meus] = await Promise.all([db.select({ cfg: t.usuarios.painelConfig }).from(t.usuarios).where(eq(t.usuarios.id, s.userId)), filtrosSalvos(s, "entregas")]);
  const cfg = (u?.cfg ?? {}) as { ocultar?: string[]; planejamentoEmail?: boolean };
  const ver = (k: string) => !(cfg.ocultar ?? []).includes(k);
  const cartoesProprios = await Promise.all(
    meus.filter((f) => f.noPainel).map(async (f) => ({ ...f, total: (await listarDemandas(s, { ...filtrosDeParams(new URLSearchParams(f.consulta)), limite: 1 })).total })),
  );
  const ontem = addDias(hoje, -1);
  const em7 = addDias(hoje, 7);
  const inicioMes = `${hoje.slice(0, 7)}-01`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Painel</h1>
        <Link href="/painel/semana" className={botaoClasses("secondary")}>
          <CalendarRange className="size-4" aria-hidden /> Planejamento semanal
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        {ver("atrasadas") && <Card titulo="Atrasadas" valor={c.atrasadas} tom="bg-status-atrasada-bg text-status-atrasada-fg" href={`/entregas?status=pendentes&legalAte=${ontem}`} />}
        {ver("venceHoje") && <Card titulo="Vencem hoje" valor={c.venceHoje} tom="bg-status-pendente-bg text-status-pendente-fg" href={`/entregas?status=pendentes&legalDe=${hoje}&legalAte=${hoje}`} />}
        {ver("tecnicoVencido") && <Card titulo="Prazo técnico vencido" valor={c.tecnicoVencido} tom="bg-status-pendente-bg text-status-pendente-fg" href={`/entregas?status=pendentes&tecAte=${ontem}&legalDe=${hoje}`} />}
        {ver("proximos7") && <Card titulo="Próximos 7 dias" valor={c.proximos7} tom="bg-surface text-text" href={`/entregas?status=pendentes&legalDe=${addDias(hoje, 1)}&legalAte=${em7}`} />}
        {ver("entreguesMes") && <Card titulo="Entregues no mês" valor={c.entreguesMes} tom="bg-status-entregue-bg text-status-entregue-fg" href={`/entregas?status=entregues&entDe=${inicioMes}`} />}
        {ver("dispensadasMes") && <Card titulo="Dispensadas no mês" valor={c.dispensadasMes} tom="bg-status-dispensada-bg text-status-dispensada-fg" href={`/entregas?status=dispensadas&entDe=${inicioMes}`} />}
      </div>
      {cartoesProprios.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          {cartoesProprios.map((f) => <Card key={f.id} titulo={f.nome} valor={f.total} tom="bg-surface text-text" href={`/entregas?${f.consulta}`} />)}
        </div>
      )}
      {ver("pessoais") && ((passos && (passos.meus > 0 || passos.meusAtrasados > 0)) || solNovas > 0 || temCert) && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          {solNovas > 0 && <Card titulo="Solicitações com resposta nova" valor={solNovas} tom="bg-status-atrasada-bg text-status-atrasada-fg" href="/solicitacoes?naoLidas=1" />}
          {passos && <Card titulo="Meus passos de processos" valor={passos.meus} tom="bg-surface text-text" href={`/processos?resp=${s.userId}`} />}
          {passos && <Card titulo="Passos atrasados" valor={passos.meusAtrasados} tom="bg-status-atrasada-bg text-status-atrasada-fg" href={`/processos?resp=${s.userId}`} />}
          {certs && temCert && <Card titulo="Certificados vencidos" valor={certs.vencidos} tom="bg-status-atrasada-bg text-status-atrasada-fg" href="/certificados?situacao=vencido" />}
          {certs && temCert && <Card titulo={`Certificados a vencer (${certs.limite} dias)`} valor={certs.aVencer} tom="bg-status-pendente-bg text-status-pendente-fg" href="/certificados?situacao=a_vencer" />}
        </div>
      )}
      {ver("tabelas") && <div className="grid gap-4 lg:grid-cols-2">
        <Tabela titulo="Por responsável" linhas={porResponsavel} filtro="resp" />
        <Tabela titulo="Por departamento" linhas={porDepartamento} filtro="depto" />
      </div>}
      <details className="rounded-lg bg-surface p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-semibold">Personalizar meu painel</summary>
        <div className="mt-3"><Personalizar ocultar={cfg.ocultar ?? []} planejamentoEmail={Boolean(cfg.planejamentoEmail)} /></div>
      </details>
    </div>
  );
}
