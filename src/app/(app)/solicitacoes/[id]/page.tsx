import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, Download, Star } from "lucide-react";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { listarRespostasPadrao, obterSolicitacao } from "@/data/solicitacoes";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { listarModelos } from "@/data/processos";
import { dataCurta } from "@/lib/formato";
import { StatusSolBadge } from "../status";
import { DadosForm, IniciarProcessoForm, ResponderForm, Silenciar } from "./forms";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function SolicitacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.solicitacoes >= 1);
  const { id } = await params;
  const sol = await obterSolicitacao(s, Number(id));
  if (!sol) notFound();
  // abrir a solicitação marca a resposta do cliente como lida
  if (sol.naoLida) await db.update(t.solicitacoes).set({ naoLidaEscritorio: false }).where(and(eq(t.solicitacoes.id, sol.id), eq(t.solicitacoes.escritorioId, s.escritorioId)));
  const [respostas, usuarios, deptos, modelos] = await Promise.all([
    listarRespostasPadrao(s),
    listarUsuariosAtivos(s),
    listarDepartamentos(s),
    s.perm.processos >= 2 ? listarModelos(s, true) : Promise.resolve([]),
  ]);
  const comCliente = sol.origem === "cliente";

  return (
    <div className="space-y-4">
      <Link href="/solicitacoes" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Solicitações
      </Link>
      <header className="space-y-1 rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold">#{sol.id} · {sol.assunto}</h1>
          <StatusSolBadge status={sol.status} />
          <span className="rounded-pill bg-surface-hover px-2 py-0.5 text-xs text-text-muted">{comCliente ? "Com o cliente" : "Interna"}</span>
          <span className="ml-auto"><Silenciar id={sol.id} silenciada={Boolean(Number(sol.silenciada))} /></span>
        </div>
        <p className="text-sm">
          {sol.empresaId ? <Link href={`/empresas/${sol.empresaId}`} className="text-link hover:underline">{sol.empresa}</Link> : <span className="text-text-muted">Sem empresa</span>}
          <span className="text-text-muted">
            {" "}· aberta por {sol.abertaPorContato ? `${sol.abertaPorContato} (cliente)` : (sol.abertaPorUsuario ?? "—")} em {dataHora.format(sol.createdAt)}
            {sol.prazo ? ` · prazo ${dataCurta(sol.prazo)}` : ""}
          </span>
        </p>
        {sol.formulario && Array.isArray(sol.respostas) && (
          <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-md bg-surface-alt p-3 text-sm sm:grid-cols-2">
            <div className="text-xs font-semibold text-text-muted sm:col-span-2">Formulário: {sol.formulario}</div>
            {(sol.respostas as { rotulo: string; valor: string }[]).map((r, i) => (
              <div key={i}><dt className="text-xs text-text-muted">{r.rotulo}</dt><dd className="whitespace-pre-wrap">{r.valor || "—"}</dd></div>
            ))}
          </dl>
        )}
        {sol.processoId && (
          <p className="text-sm">Processo ligado: <Link href={`/processos/${sol.processoId}`} className="text-link hover:underline">#{sol.processoId}</Link></p>
        )}
        {sol.avaliacao && (
          <p className="flex items-center gap-1 text-sm">
            <Star className="size-4 text-warning" aria-hidden /> Avaliação do cliente: {sol.avaliacao}/5{sol.avaliacaoComentario ? ` — ${sol.avaliacaoComentario}` : ""}
          </p>
        )}
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          <ol className="space-y-3">
            {sol.mensagens.map((m) => {
              const anexos = sol.anexos.filter((a) => a.mensagemId === m.id);
              if (m.tipo === "evento")
                return (
                  <li key={m.id} className="text-center text-xs text-text-muted">
                    {m.usuario ?? "Sistema"} · {m.texto} · {dataHora.format(m.createdAt)}
                  </li>
                );
              const doCliente = Boolean(m.contato);
              return (
                <li
                  key={m.id}
                  className={`rounded-lg p-4 shadow-sm ${m.tipo === "nota_interna" ? "bg-status-justificada-bg" : doCliente ? "mr-12 bg-surface" : "ml-12 bg-status-entregue-bg"}`}
                >
                  <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-text-muted">
                    <span className="font-semibold text-text">
                      {doCliente ? `${m.contato} (cliente)` : (m.usuario ?? "—")}
                      {m.tipo === "nota_interna" && " · nota interna"}
                    </span>
                    <time>{dataHora.format(m.createdAt)}</time>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{m.texto}</p>
                  {anexos.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-3 text-xs">
                      {anexos.map((a) => (
                        <li key={a.id}>
                          <a href={`/api/solicitacao-anexos/${a.id}`} className="inline-flex items-center gap-1 text-link hover:underline">
                            <Download className="size-3" aria-hidden /> {a.nome}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          <ResponderForm id={sol.id} comCliente={comCliente} status={sol.status} respostas={respostas} />
        </div>
        <aside className="space-y-4">
          <section className="rounded-lg bg-surface p-4 shadow-sm">
            <h2 className="mb-2 text-sm font-semibold">Dados</h2>
            <DadosForm key={`${sol.status}-${sol.responsavelId}-${sol.departamentoId}-${sol.prazo}`} id={sol.id} status={sol.status} responsavelId={sol.responsavelId} departamentoId={sol.departamentoId} prazo={sol.prazo} usuarios={usuarios} departamentos={deptos} />
          </section>
          {s.perm.processos >= 2 && sol.empresaId && !sol.processoId && (
            <section className="rounded-lg bg-surface p-4 shadow-sm">
              <h2 className="mb-2 text-sm font-semibold">Virar processo</h2>
              <IniciarProcessoForm id={sol.id} modelos={modelos.map((m) => ({ id: m.id, nome: m.nome }))} />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
