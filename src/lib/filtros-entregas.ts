import type { FiltroStatus, FiltrosDemandas } from "@/data/demandas";

export const opcoesStatus: { valor: FiltroStatus; rotulo: string; cor: string }[] = [
  { valor: "pendentes", rotulo: "Pendentes", cor: "bg-status-pendente-bg" },
  { valor: "justificadas", rotulo: "Justificadas", cor: "bg-status-justificada-bg" },
  { valor: "entregues", rotulo: "Entregues", cor: "bg-status-entregue-bg" },
  { valor: "dispensadas", rotulo: "Dispensadas", cor: "bg-status-dispensada-bg" },
];

const ordens = ["prazo_legal", "prazo_tecnico", "empresa", "obrigacao", "competencia"] as const;

/** Lê os filtros da URL (usado pela tela e pela exportação). */
export function filtrosDeParams(sp: URLSearchParams): FiltrosDemandas {
  const um = (k: string) => sp.get(k) || undefined;
  // datas: só AAAA-MM-DD (competência: AAAA-MM); valor estranho vira "sem filtro" em vez de erro no banco
  const data = (k: string) => { const v = um(k); return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined; };
  const mes = (k: string) => { const v = um(k); return v && /^\d{4}-\d{2}$/.test(v) ? v : undefined; };
  const status = sp.getAll("status").filter((x): x is FiltroStatus => opcoesStatus.some((o) => o.valor === x));
  const ordem = um("ordem");
  return {
    q: um("q")?.slice(0, 200),
    status: status.length ? status : ["pendentes"],
    legalDe: data("legalDe"),
    legalAte: data("legalAte"),
    tecDe: data("tecDe"),
    tecAte: data("tecAte"),
    compDe: mes("compDe"),
    compAte: mes("compAte"),
    entDe: data("entDe"),
    entAte: data("entAte"),
    ordem: (ordens as readonly string[]).includes(ordem ?? "") ? (ordem as FiltrosDemandas["ordem"]) : "prazo_legal",
    pagina: Math.max(1, Number(um("p") ?? 1) || 1),
    tagId: Number(um("tag")) || undefined,
    responsavelId: Number(um("resp")) || undefined,
    departamentoId: Number(um("depto")) || undefined,
    grupoObrigacaoId: Number(um("gobr")) || undefined,
  };
}

export function paramsDeObjeto(sp: Record<string, string | string[] | undefined>): URLSearchParams {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of ([] as string[]).concat(v ?? [])) u.append(k, x);
  return u;
}
