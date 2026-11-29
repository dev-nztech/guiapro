import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessaoPortal } from "@/data/portal";
import { dataCurta } from "@/lib/formato";

export const metadata = { title: "Processos" };
const rotulo: Record<string, string> = { em_andamento: "Em andamento", concluido: "Concluído", suspenso: "Suspenso", desistencia: "Encerrado" };

export default async function ProcessosPortal() {
  const s = await exigirSessaoPortal();
  const procs = await db
    .select({ id: t.processos.id, nome: t.processos.nome, status: t.processos.status, iniciadoEm: t.processos.iniciadoEm, previsao: t.processos.previsao, concluidoEm: t.processos.concluidoEm, docsToken: t.processos.docsToken, docsExpiraEm: t.processos.docsExpiraEm })
    .from(t.processos)
    .where(and(eq(t.processos.empresaId, s.empresaId), eq(t.processos.escritorioId, s.escritorioId), eq(t.processos.visivelPortal, true)))
    .orderBy(desc(t.processos.iniciadoEm))
    .limit(50);
  const ids = procs.map((p) => p.id);
  const [passos, docs] = ids.length
    ? await Promise.all([
        db.select({ processoId: t.processoPassos.processoId, titulo: t.processoPassos.titulo, prazo: t.processoPassos.prazo, concluidoEm: t.processoPassos.concluidoEm, pulado: t.processoPassos.pulado }).from(t.processoPassos).where(inArray(t.processoPassos.processoId, ids)).orderBy(asc(t.processoPassos.ordem)),
        db.select().from(t.processoDocs).where(inArray(t.processoDocs.processoId, ids)).orderBy(asc(t.processoDocs.id)),
      ])
    : [[], []];
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Processos</h1>
      {procs.length === 0 && <p className="text-sm text-text-muted">Nenhum processo em andamento com o escritório.</p>}
      {procs.map((p) => {
        const ps = passos.filter((x) => x.processoId === p.id && !x.pulado);
        const feitos = ps.filter((x) => x.concluidoEm).length;
        const pend = docs.filter((d) => d.processoId === p.id && d.status === "pendente");
        const linkOk = p.docsToken && p.docsExpiraEm && p.docsExpiraEm > new Date();
        return (
          <article key={p.id} className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
            <header className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">{p.nome}</h2>
              <span className="rounded-pill bg-surface-alt px-2 py-0.5 text-[11px]">{rotulo[p.status]}</span>
              <span className="ml-auto text-xs text-text-muted">início {dataCurta(p.iniciadoEm)} · previsão {dataCurta(p.previsao)}</span>
            </header>
            <div className="h-2 overflow-hidden rounded-pill bg-surface-alt" role="progressbar" aria-valuenow={feitos} aria-valuemin={0} aria-valuemax={ps.length} aria-label="Andamento">
              <div className="h-full bg-success" style={{ width: `${ps.length ? (feitos / ps.length) * 100 : 0}%` }} />
            </div>
            <ol className="space-y-1 text-sm">
              {ps.map((x, i) => (
                <li key={i} className={`flex gap-2 ${x.concluidoEm ? "text-text-muted" : ""}`}>
                  <span aria-hidden>{x.concluidoEm ? "✓" : "○"}</span>
                  <span className={x.concluidoEm ? "line-through" : ""}>{x.titulo.replace(/^↳ /, "")}</span>
                  {!x.concluidoEm && x.prazo && <span className="text-xs text-text-muted">previsto {dataCurta(x.prazo)}</span>}
                </li>
              ))}
            </ol>
            {pend.length > 0 && (
              <div className="rounded-md bg-status-pendente-bg p-3 text-sm text-status-pendente-fg">
                O escritório precisa de: {pend.map((d) => d.nome).join(", ")}.{" "}
                {linkOk && <Link href={`/envio-processo/${p.docsToken}`} className="font-semibold underline">Enviar agora</Link>}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
