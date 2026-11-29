import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, Download } from "lucide-react";
import { db, t } from "@/db";
import { exigirSessaoPortal } from "@/data/portal";
import { anexosDa, mensagensDa, rotuloStatusSol } from "@/data/solicitacoes";
import { AvaliarForm, ResponderPortalForm } from "./forms";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function SolicitacaoPortal({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessaoPortal();
  const id = Number((await params).id);
  const [sol] = await db
    .select({ id: t.solicitacoes.id, assunto: t.solicitacoes.assunto, status: t.solicitacoes.status, naoLida: t.solicitacoes.naoLidaCliente, avaliacao: t.solicitacoes.avaliacao })
    .from(t.solicitacoes)
    .where(and(eq(t.solicitacoes.id, id), eq(t.solicitacoes.empresaId, s.empresaId), eq(t.solicitacoes.escritorioId, s.escritorioId), eq(t.solicitacoes.origem, "cliente")));
  if (!sol) notFound();
  if (sol.naoLida) await db.update(t.solicitacoes).set({ naoLidaCliente: false }).where(eq(t.solicitacoes.id, sol.id));
  const [mensagens, anexos] = await Promise.all([mensagensDa(sol.id, false), anexosDa(sol.id, false)]);
  return (
    <div className="space-y-4">
      <Link href="/portal" className="inline-flex items-center gap-1 text-sm text-link hover:underline"><ArrowLeft className="size-4" aria-hidden /> Início</Link>
      <h1 className="text-lg font-semibold">#{sol.id} · {sol.assunto}</h1>
      <p className="text-sm text-text-muted">Situação: {rotuloStatusSol[sol.status]}</p>
      <ol className="space-y-3">
        {mensagens.map((m) => {
          const meu = Boolean(m.contato);
          const arq = anexos.filter((a) => a.mensagemId === m.id);
          return (
            <li key={m.id} className={`rounded-lg p-4 shadow-sm ${meu ? "ml-12 bg-status-entregue-bg" : "mr-12 bg-surface"}`}>
              <div className="mb-1 flex justify-between gap-2 text-xs text-text-muted">
                <span className="font-semibold text-text">{meu ? m.contato : `${m.usuario ?? "Escritório"} (escritório)`}</span>
                <time>{dataHora.format(m.createdAt)}</time>
              </div>
              <p className="whitespace-pre-wrap text-sm">{m.texto}</p>
              {arq.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-3 text-xs">
                  {arq.map((a) => (
                    <li key={a.id}>
                      <a href={`/api/solicitacao-anexos/${a.id}`} className="inline-flex items-center gap-1 text-link hover:underline"><Download className="size-3" aria-hidden /> {a.nome}</a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      <ResponderPortalForm id={sol.id} finalizada={sol.status === "finalizada"} />
      {sol.status === "finalizada" && <AvaliarForm id={sol.id} atual={sol.avaliacao} />}
    </div>
  );
}
