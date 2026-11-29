import Link from "next/link";
import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { calcularNps } from "@/lib/nps";
import { addDias } from "@/lib/prazos";
import { hojeIso } from "@/data/sessao";

export const metadata = { title: "Satisfação dos clientes" };
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function NpsPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const s = await exigirPermissao((p) => p.relatorios);
  const dias = [30, 90, 180, 365].includes(Number((await searchParams).dias)) ? Number((await searchParams).dias) : 365;
  const desde = new Date(`${addDias(hojeIso(), -dias)}T03:00:00Z`);
  const [respostas, aval] = await Promise.all([
    db
      .select({ id: t.npsRespostas.id, nota: t.npsRespostas.nota, comentario: t.npsRespostas.comentario, em: t.npsRespostas.createdAt, empresa: t.empresas.razaoSocial, empresaId: t.empresas.id, contato: t.contatos.nome })
      .from(t.npsRespostas)
      .innerJoin(t.empresas, eq(t.empresas.id, t.npsRespostas.empresaId))
      .leftJoin(t.contatos, eq(t.contatos.id, t.npsRespostas.contatoId))
      .where(and(eq(t.npsRespostas.escritorioId, s.escritorioId), gte(t.npsRespostas.createdAt, desde)))
      .orderBy(desc(t.npsRespostas.id)),
    db
      .select({ media: sql<number>`AVG(${t.solicitacoes.avaliacao})`, n: sql<number>`COUNT(${t.solicitacoes.avaliacao})` })
      .from(t.solicitacoes)
      .where(and(eq(t.solicitacoes.escritorioId, s.escritorioId), isNotNull(t.solicitacoes.avaliacao), gte(t.solicitacoes.updatedAt, desde))),
  ]);
  const r = calcularNps(respostas.map((x) => x.nota));
  const dist = Array.from({ length: 11 }, (_, i) => respostas.filter((x) => x.nota === i).length);
  const max = Math.max(1, ...dist);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link href="/relatorios" className="text-sm text-link hover:underline">‹ Relatórios</Link>
          <h1 className="text-lg font-semibold">Satisfação dos clientes</h1>
        </div>
        <nav className="flex gap-2 text-sm" aria-label="Período">
          {[30, 90, 180, 365].map((d) => <Link key={d} href={`/relatorios/nps?dias=${d}`} className={`rounded-pill px-3 py-1 ${d === dias ? "bg-accent text-on-accent" : "bg-surface shadow-sm"}`}>{d} dias</Link>)}
        </nav>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-surface p-4 shadow-sm"><div className="text-xs text-text-muted">NPS</div><div className="text-3xl font-semibold">{r.nps ?? "—"}</div><div className="text-xs text-text-muted">{r.respostas} resposta(s)</div></div>
        <div className="rounded-lg bg-status-entregue-bg p-4 text-status-entregue-fg shadow-sm"><div className="text-xs">Promotores (9–10)</div><div className="text-3xl font-semibold">{r.promotores}</div></div>
        <div className="rounded-lg bg-status-atrasada-bg p-4 text-status-atrasada-fg shadow-sm"><div className="text-xs">Detratores (0–6)</div><div className="text-3xl font-semibold">{r.detratores}</div></div>
        <div className="rounded-lg bg-surface p-4 shadow-sm"><div className="text-xs text-text-muted">Avaliação das solicitações</div><div className="text-3xl font-semibold">{Number(aval[0]?.n) ? Number(aval[0].media).toFixed(1) : "—"}</div><div className="text-xs text-text-muted">de 5, em {Number(aval[0]?.n ?? 0)} solicitação(ões)</div></div>
      </div>
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Distribuição das notas</h2>
        <div className="flex h-32 items-end gap-2" role="img" aria-label={`Notas: ${dist.map((n, i) => `${i}: ${n}`).join(", ")}`}>
          {dist.map((n, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-text-muted">{n || ""}</span>
              <div className={`w-full rounded-t ${i >= 9 ? "bg-success" : i >= 7 ? "bg-border-input" : "bg-danger"}`} style={{ height: `${(n / max) * 90}px` }} />
              <span className="text-xs">{i}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold">Respostas</h2>
        {respostas.length === 0 && <p className="text-sm text-text-muted">Nenhuma resposta no período. A pesquisa aparece no portal do cliente a cada 90 dias (Configurações).</p>}
        <ul className="divide-y divide-border text-sm">
          {respostas.map((x) => (
            <li key={x.id} className="flex flex-wrap gap-3 py-2">
              <span className={`w-8 text-center font-semibold ${x.nota >= 9 ? "text-success" : x.nota <= 6 ? "text-danger" : ""}`}>{x.nota}</span>
              <Link href={`/empresas/${x.empresaId}`} className="text-link hover:underline">{x.empresa}</Link>
              <span className="text-xs text-text-muted">{x.contato ?? ""} · {dataHora.format(x.em)}</span>
              {x.comentario && <p className="w-full pl-11 text-text-muted">{x.comentario}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
