import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, GitBranch, Mail, ShieldAlert } from "lucide-react";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { obterProcesso, rotuloStatusProcesso, type StatusProcesso } from "@/data/processos";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { dataCurta, formatarDocumento } from "@/lib/formato";
import { Imprimir } from "../../painel/semana/imprimir";
import { Progresso, StatusProcessoBadge } from "../status";
import {
  AnexarForm,
  AutorizarPasso,
  ComentarForm,
  ConcluirPasso,
  EditarPasso,
  EditarProcessoForm,
  ExcluirAnexo,
  IncluirPasso,
  ReabrirPasso,
  StatusForm,
  EmailCliente,
  PedirDocumentos,
  PortalProcesso,
  SituacaoDoc,
} from "./forms";
import { aplicarModelo } from "@/lib/modelo-texto";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

const rotuloAcao: Record<string, string> = {
  criado: "Processo iniciado",
  passo_concluido: "Passo concluído",
  passo_reaberto: "Passo reaberto",
  decisao: "Decisão tomada",
  docs_pedidos: "Documentos pedidos ao cliente",
  doc_recebido: "Documento recebido do cliente",
  email_cliente: "E-mail enviado ao cliente",
  passo_incluido: "Passo incluído",
  passo_autorizado: "Passo autorizado",
  passo_responsavel: "Passo alterado",
  comentario: "Comentário",
  status: "Status alterado",
  gestor: "Gestor alterado",
  anexo_incluido: "Arquivo anexado",
  anexo_excluido: "Arquivo excluído",
  email_enviado: "Cliente avisado por e-mail",
  email_falhou: "Falha no aviso por e-mail",
};

function detalhe(acao: string, d: unknown): string | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (acao === "comentario") return String(o.texto ?? "");
  if (acao.startsWith("passo_")) return [o.passo, o.prazo ? `prazo ${dataCurta(String(o.prazo))}` : null].filter(Boolean).join(" · ");
  if (acao === "status") {
    const para = rotuloStatusProcesso[o.para as StatusProcesso] ?? String(o.para);
    return `${rotuloStatusProcesso[o.de as StatusProcesso] ?? o.de} → ${para}${o.motivo ? ` — ${o.motivo}` : ""}${o.automatico ? " (todos os passos concluídos)" : ""}`;
  }
  if (acao === "anexo_incluido" || acao === "anexo_excluido") return String(o.arquivo ?? "");
  if (acao === "email_enviado") return `Para: ${(o.para as string[] | undefined)?.join(", ")}`;
  if (acao === "email_falhou") return String(o.erro ?? "");
  if (acao === "docs_pedidos") return ((o.itens as string[]) ?? []).join(", ");
  if (acao === "doc_recebido") return `${o.documento ?? ""}${o.arquivo ? ` · ${o.arquivo}` : ""}`;
  if (acao === "email_cliente") return `${o.assunto ?? ""} → ${((o.para as string[]) ?? []).join(", ")}`;
  if (acao === "decisao") return `${o.passo}: ${o.escolha}${o.pulados ? ` · ${o.pulados} passo(s) pulado(s)` : ""}`;
  if (acao === "criado") return o.modelo ? `Modelo: ${o.modelo}${o.recorrente ? " (recorrente)" : ""}` : "Sem modelo";
  return null;
}

export default async function ProcessoPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.processos >= 1);
  const { id } = await params;
  const p = await obterProcesso(s, Number(id));
  if (!p) notFound();
  const hoje = hojeIso();
  const usuarios = await listarUsuariosAtivos(s);
  const gestor = s.perm.processos >= 2 || p.gestorId === s.userId;
  const podeAutorizar = p.gestorId === s.userId || s.perm.processos >= 3;
  const andamento = p.status === "em_andamento";
  const feitos = p.passos.filter((x) => x.concluidoEm).length;
  const atrasado = andamento && p.previsao < hoje;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/processos" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Gestão de processos
        </Link>
        <Imprimir />
      </div>

      <header className="space-y-2 rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold">{p.nome}</h1>
          <StatusProcessoBadge status={p.status} atrasado={atrasado} />
          <Progresso feitos={feitos} total={p.passos.length} />
        </div>
        <p className="text-sm">
          <Link href={`/empresas/${p.empresaId}`} className="text-link hover:underline">{p.empresa}</Link>{" "}
          <span className="text-text-muted">[{p.codigoInterno ?? "—"}] {formatarDocumento(p.cnpjCpf)}</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
          <div><dt className="text-xs text-text-muted">Gestor</dt><dd>{p.gestor ?? "—"}</dd></div>
          <div><dt className="text-xs text-text-muted">Modelo</dt><dd>{p.modelo ?? "Sem modelo"}{p.recorrenteId ? " · recorrente" : ""}</dd></div>
          <div><dt className="text-xs text-text-muted">Início</dt><dd>{dataCurta(p.iniciadoEm)}</dd></div>
          <div><dt className="text-xs text-text-muted">Previsão</dt><dd className={atrasado ? "font-semibold text-danger" : ""}>{dataCurta(p.previsao)}</dd></div>
          <div><dt className="text-xs text-text-muted">Concluído em</dt><dd>{p.concluidoEm ? dataHora.format(p.concluidoEm) : "—"}</dd></div>
        </dl>
        {p.observacoes && <p className="whitespace-pre-wrap text-sm text-text-muted">{p.observacoes}</p>}
      </header>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Passos</h2>
        {p.passos.length === 0 && <p className="text-sm text-text-muted">Nenhum passo ainda. Inclua o primeiro abaixo.</p>}
        <ol className="divide-y divide-border">
          {p.passos.map((x) => {
            const feito = Boolean(x.concluidoEm);
            const meu = x.responsavelId === s.userId;
            const travado = x.pedeAutorizacao && !x.autorizadoEm;
            const opcoes = (x.opcoes ?? "").split("\n").map((o) => o.trim()).filter(Boolean);
            const decisao = x.condOrdem ? p.passos.find((y) => y.ordem === x.condOrdem) : undefined;
            const aguardando = Boolean(decisao && !decisao.escolha);
            const passoAtrasado = !feito && x.prazo && x.prazo < hoje;
            return (
              <li key={x.id} className="flex flex-wrap items-start gap-3 py-3">
                <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${feito ? "bg-success text-on-success" : "bg-surface-hover"}`} aria-hidden>
                  {x.pulado ? "–" : feito ? "✓" : x.ordem}
                </span>
                <div className="min-w-56 flex-1 space-y-1">
                  <div className={`font-semibold ${feito ? "text-text-muted line-through" : ""}`}>{x.titulo}</div>
                  {decisao && (
                    <p className="inline-flex items-center gap-1 rounded bg-surface-alt px-1.5 py-0.5 text-xs text-text-muted">
                      <GitBranch className="size-3" aria-hidden /> Caminho: se &quot;{decisao.titulo}&quot; = {x.condOpcao}
                      {x.pulado ? " · pulado (outra resposta foi escolhida)" : aguardando ? " · aguardando a decisão" : ""}
                    </p>
                  )}
                  {opcoes.length > 0 && (
                    <p className="inline-flex items-center gap-1 rounded bg-surface-alt px-1.5 py-0.5 text-xs">
                      <GitBranch className="size-3" aria-hidden /> Decisão: {x.escolha ? <strong>{x.escolha}</strong> : opcoes.join(" / ")}
                    </p>
                  )}
                  {x.descricao && <p className="whitespace-pre-wrap text-xs text-text-muted">{x.descricao}</p>}
                  <div className="flex flex-wrap gap-x-3 text-xs text-text-muted">
                    <span>{x.responsavel ?? "Sem responsável"}</span>
                    {x.prazo && <span className={passoAtrasado ? "font-semibold text-danger" : ""}>Prazo {dataCurta(x.prazo)}</span>}
                    {x.pedeAutorizacao && (
                      <span className="inline-flex items-center gap-1"><ShieldAlert className="size-3" aria-hidden />{x.autorizadoEm ? "Autorizado" : "Precisa de autorização do gestor"}</span>
                    )}
                    {x.emailCliente && <span className="inline-flex items-center gap-1"><Mail className="size-3" aria-hidden />Avisa o cliente ao concluir</span>}
                    {feito && !x.pulado && x.concluidoEm && <span>Concluído por {x.concluidoPor ?? "—"} em {dataHora.format(x.concluidoEm)}</span>}
                  </div>
                  {gestor && andamento && !feito && (
                    <div className="pt-1 print:hidden"><EditarPasso passoId={x.id} responsavelId={x.responsavelId} prazo={x.prazo} usuarios={usuarios} /></div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  {!feito && andamento && travado && podeAutorizar && <AutorizarPasso passoId={x.id} />}
                  {!feito && andamento && !travado && !aguardando && (gestor || meu) && <ConcluirPasso passoId={x.id} opcoes={opcoes} email={x.emailCliente ? { para: p.emails, texto: aplicarModelo(x.textoEmail?.trim() || 'Olá,\n\nInformamos que a etapa "{passo}" do processo "{processo}" foi concluída.\n\nQualquer dúvida, é só responder este e-mail.', { empresa: p.empresa, processo: p.nome, passo: x.titulo }) } : undefined} />}
                  {feito && !x.pulado && gestor && <ReabrirPasso passoId={x.id} />}
                </div>
              </li>
            );
          })}
        </ol>
        {gestor && p.status !== "desistencia" && <div className="print:hidden"><IncluirPasso processoId={p.id} usuarios={usuarios} gestorId={p.gestorId} /></div>}
      </section>

      {gestor && (
        <div className="grid gap-4 lg:grid-cols-2 print:hidden">
          <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
            <h2 className="text-sm font-semibold">Status</h2>
            <StatusForm processoId={p.id} status={p.status} />
          </section>
          <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
            <h2 className="text-sm font-semibold">Dados do processo</h2>
            <EditarProcessoForm processoId={p.id} nome={p.nome} gestorId={p.gestorId} previsao={p.previsao} observacoes={p.observacoes} usuarios={usuarios} />
          </section>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 print:hidden">
        <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Documentos pedidos ao cliente ({p.docs.filter((d) => d.status === "recebido").length}/{p.docs.length})</h2>
          {p.docs.length > 0 && (
            <ul className="divide-y divide-border text-sm">
              {p.docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className={d.status === "recebido" ? "text-success" : d.status === "dispensado" ? "text-text-muted line-through" : ""}>{d.status === "recebido" ? "✓ " : ""}{d.nome}</span>
                  <span className="text-xs text-text-muted">{d.status === "recebido" && d.recebidoEm ? `recebido ${dataHora.format(d.recebidoEm)}` : d.status}</span>
                  {gestor && <span className="ml-auto"><SituacaoDoc docId={d.id} status={d.status} /></span>}
                </li>
              ))}
            </ul>
          )}
          {p.docsToken && p.docsExpiraEm && p.docsExpiraEm > new Date() && (
            <p className="break-all text-xs text-text-muted">Link de envio do cliente (até {dataCurta(p.docsExpiraEm.toISOString().slice(0, 10))}): <code>{process.env.APP_URL ?? ""}/envio-processo/{p.docsToken}</code></p>
          )}
          {gestor && <PedirDocumentos processoId={p.id} />}
        </section>
        <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Comunicar o cliente</h2>
          {gestor ? <EmailCliente processoId={p.id} para={p.emails} /> : <p className="text-xs text-text-muted">Só o gestor envia comunicados.</p>}
          {s.perm.processos >= 2 && <PortalProcesso processoId={p.id} visivel={p.visivelPortal} />}
        </section>
      </div>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Arquivos</h2>
        {p.anexos.length === 0 ? (
          <p className="text-sm text-text-muted">Nenhum arquivo.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {p.anexos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
                <a href={`/api/processo-anexos/${a.id}`} className="inline-flex items-center gap-1 text-link hover:underline">
                  <Download className="size-4" aria-hidden /> {a.nome}
                </a>
                <span className="text-xs text-text-muted">
                  {a.passoId ? p.passos.find((x) => x.id === a.passoId)?.titulo ?? "" : "Processo"} · {(a.tamanho / 1024).toFixed(0)} KB · {dataHora.format(a.criadoEm)}{a.enviadoPor ? ` · ${a.enviadoPor}` : ""}
                </span>
                {gestor && <span className="ml-auto print:hidden"><ExcluirAnexo id={a.id} /></span>}
              </li>
            ))}
          </ul>
        )}
        <div className="print:hidden"><AnexarForm processoId={p.id} passos={p.passos.map((x) => ({ id: x.id, titulo: x.titulo }))} /></div>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Histórico</h2>
        <ComentarForm processoId={p.id} />
        <ol className="space-y-3 border-l-2 border-border pl-4">
          {p.eventos.map((ev) => (
            <li key={ev.id} className="text-sm">
              <div>
                <span className="font-semibold">{rotuloAcao[ev.acao] ?? ev.acao}</span>
                <span className="text-text-muted"> · {ev.usuario ?? "Sistema"} · </span>
                <time dateTime={ev.createdAt.toISOString()} className="text-text-muted">{dataHora.format(ev.createdAt)}</time>
              </div>
              {detalhe(ev.acao, ev.detalhe) && <p className="text-text-muted">{detalhe(ev.acao, ev.detalhe)}</p>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
