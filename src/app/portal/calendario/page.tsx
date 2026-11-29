import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { exigirSessaoPortal } from "@/data/portal";
import { calendarioDoPortal, hojeSP, type ItemCalendario } from "@/data/comunicados";
import { dataCurta } from "@/lib/formato";

export const metadata = { title: "Calendário" };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const pad = (n: number) => String(n).padStart(2, "0");

const cor: Record<ItemCalendario["tipo"], string> = {
  vencimento: "bg-status-pendente-bg text-status-pendente-fg",
  evento: "bg-status-justificada-bg text-status-justificada-fg",
  feriado: "bg-surface-alt text-text-muted",
};

export default async function CalendarioPortal({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const s = await exigirSessaoPortal();
  const hoje = hojeSP();
  const m = (await searchParams).m;
  const [ano, mes] = m && /^\d{4}-\d{2}$/.test(m) ? m.split("-").map(Number) : [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const inicio = `${ano}-${pad(mes)}-01`;
  const fim = `${ano}-${pad(mes)}-${pad(ultimo)}`;
  const itens = await calendarioDoPortal(s, inicio, fim);
  const porDia = new Map<string, ItemCalendario[]>();
  for (const i of itens) porDia.set(i.data, [...(porDia.get(i.data) ?? []), i]);

  const primeiroDiaSemana = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
  const celulas: (number | null)[] = [...Array(primeiroDiaSemana).fill(null), ...Array.from({ length: ultimo }, (_, i) => i + 1)];
  while (celulas.length % 7) celulas.push(null);
  const ant = mes === 1 ? `${ano - 1}-12` : `${ano}-${pad(mes - 1)}`;
  const prox = mes === 12 ? `${ano + 1}-01` : `${ano}-${pad(mes + 1)}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Calendário · {MESES[mes - 1]} de {ano}</h1>
        <nav aria-label="Mês" className="flex items-center gap-3 text-sm">
          <Link href={`/portal/calendario?m=${ant}`} className="inline-flex items-center text-link hover:underline"><ChevronLeft className="size-4" aria-hidden /> Anterior</Link>
          <Link href="/portal/calendario" className="text-link hover:underline">Hoje</Link>
          <Link href={`/portal/calendario?m=${prox}`} className="inline-flex items-center text-link hover:underline">Próximo <ChevronRight className="size-4" aria-hidden /></Link>
        </nav>
      </div>
      <p className="flex flex-wrap gap-3 text-xs text-text-muted">
        <span><span className={`rounded px-1.5 ${cor.vencimento}`}>vencimento</span> das obrigações da {s.empresa}</span>
        <span><span className={`rounded px-1.5 ${cor.evento}`}>aviso</span> do escritório</span>
        <span><span className={`rounded px-1.5 ${cor.feriado}`}>feriado</span> nacional</span>
      </p>

      <div className="hidden overflow-hidden rounded-lg bg-surface shadow-sm md:block">
        <div className="grid grid-cols-7 border-b border-border text-center text-xs font-semibold text-text-muted">
          {SEMANA.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {celulas.map((d, i) => {
            const iso = d ? `${ano}-${pad(mes)}-${pad(d)}` : "";
            const doDia = d ? porDia.get(iso) ?? [] : [];
            return (
              <div key={i} className={`min-h-24 border-b border-r border-border p-1 text-xs ${d ? "" : "bg-surface-alt"}`}>
                {d && <div className={`mb-1 text-right ${iso === hoje ? "font-bold text-text" : "text-text-muted"}`}>{d}</div>}
                <ul className="space-y-0.5">
                  {doDia.map((x, j) => (
                    <li key={j} title={x.detalhe ?? undefined} className={`truncate rounded px-1 ${cor[x.tipo]} ${x.entregue ? "line-through opacity-70" : ""}`}>{x.titulo}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {/* lista: no celular e para leitores de tela */}
      <section className="rounded-lg bg-surface p-4 shadow-sm md:sr-only">
        <h2 className="mb-2 text-sm font-semibold">Datas do mês</h2>
        {itens.length === 0 ? (
          <p className="text-sm text-text-muted">Nada neste mês.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {itens.map((x, j) => (
              <li key={j} className="flex flex-wrap gap-2 py-2">
                <span className="w-16 tabular-nums">{dataCurta(x.data)}</span>
                <span className={`rounded px-1.5 text-xs ${cor[x.tipo]}`}>{x.tipo === "evento" ? "aviso" : x.tipo}</span>
                <span>{x.titulo}{x.entregue ? " (já entregue)" : ""}</span>
                {x.detalhe && <span className="w-full text-xs text-text-muted">{x.detalhe}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
