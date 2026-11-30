import Link from "next/link";
import { exigirPermissao } from "@/data/sessao";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { documentosDoRobo } from "@/lib/robo-documentos";
import { AbasEcontinuo } from "../abas";

export const metadata = { title: "e-Contínuo: consulta documentos" };
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const ROTULO: Record<string, string> = { processado: "Processado", ignorado: "Ignorado", sem_template: "Não reconhecido", sem_empresa: "Sem empresa", sem_obrigacao: "Sem obrigação", sem_demanda: "Sem demanda", conferir: "Conferir cliente", erro: "Erro" };
const COR: Record<string, string> = { processado: "text-success", erro: "text-danger", sem_template: "text-danger", conferir: "text-warning", sem_empresa: "text-warning" };

export default async function Documentos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigirPermissao((p) => p.configuracoes);
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.p) || 1);
  const { linhas, temMais } = await documentosDoRobo(s.escritorioId, { status: sp.status, q: sp.q }, pagina);
  const href = (p: number) => `/econtinuo/documentos?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.status ? { status: sp.status } : {}), p: String(p) })}`;
  return (
    <div className="space-y-4">
      <AbasEcontinuo ativa="/econtinuo/documentos" />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm">
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs font-semibold">Localizar<input name="q" type="search" defaultValue={sp.q} placeholder="Arquivo, empresa, obrigação ou template" className={inputClasses} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Situação
          <select name="status" defaultValue={sp.status ?? ""} className={inputClasses}><option value="">Todas</option>{Object.entries(ROTULO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
        </label>
        <button type="submit" className={botaoClasses("primary")}>Filtrar</button>
      </form>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-surface-alt text-left text-xs"><tr><th className="p-3">Recebido</th><th className="p-3">Arquivo</th><th className="p-3">Template</th><th className="p-3">Empresa / obrigação</th><th className="p-3">Situação</th></tr></thead>
          <tbody className="divide-y divide-border">
            {linhas.map(({ d, template, empresa, obrigacao }) => (
              <tr key={d.id} className="align-top">
                <td className="whitespace-nowrap p-3">{dataHora.format(d.createdAt)}<div className="text-xs text-text-muted">{d.agente ?? ""}</div></td>
                <td className="p-3">{d.nomeOriginal}{d.caminhoLocal && <div className="text-xs text-text-muted">cópia: {d.caminhoLocal}</div>}</td>
                <td className="p-3">{template ?? "—"}</td>
                <td className="p-3">{empresa ?? "—"}{obrigacao && <div className="text-xs text-text-muted">{obrigacao}{d.competencia ? ` · ${d.competencia.slice(5, 7)}/${d.competencia.slice(0, 4)}` : ""}</div>}{d.demandaId && <Link href={`/entregas/${d.demandaId}`} className="text-xs text-link hover:underline">demanda #{d.demandaId}</Link>}</td>
                <td className="p-3"><span className={`font-semibold ${COR[d.status] ?? ""}`}>{ROTULO[d.status]}</span><div className="text-xs text-text-muted">{d.mensagem}</div></td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={5} className="p-4 text-text-muted">Nenhum documento recebido do agente ainda.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        {pagina > 1 && <Link href={href(pagina - 1)} className={botaoClasses("secondary", "sm")}>‹ Anteriores</Link>}
        {temMais && <Link href={href(pagina + 1)} className={botaoClasses("secondary", "sm")}>Próximos ›</Link>}
      </div>
    </div>
  );
}
