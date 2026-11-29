import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { obterDemandaDetalhe } from "@/data/demandas";
import { estaAtrasada } from "@/lib/prazos";
import { competencia, dataCurta, formatarDocumento } from "@/lib/formato";
import { StatusBadge, type StatusVisual } from "@/components/ui/status-badge";
import { db, t } from "@/db";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { estaAberta } from "@/data/demandas";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { whatsappConfigurado } from "@/lib/whatsapp";
import { formatarTelefone } from "@/lib/telefone";
import { AnexoAcoes, BaixaForm, ComentarioForm, DispensaForm, EnviarAnexoButton, WhatsappButton, JustificarForm, PrazoForm, ResponsavelForm, VoltarPendenteForm } from "./forms";

const rotuloAcao: Record<string, string> = {
  gerada: "Demanda gerada",
  entregue: "Baixa registrada",
  baixa_rapida: "Baixa rápida",
  dispensada: "Dispensada",
  justificada: "Justificada",
  voltou_pendente: "Voltou para pendente",
  prazo_alterado: "Prazo alterado",
  anexo_incluido: "Arquivo anexado",
  anexo_enviado: "Guia enviada por e-mail",
  envio_falhou: "Falha no envio do e-mail",
  responsavel_alterado: "Responsável alterado",
  anexo_excluido: "Arquivo excluído",
  envio_cancelado: "Envio cancelado",
  criada_avulsa: "Demanda avulsa criada",
  anexo_lido: "Guia aberta pelo cliente",
  comentario: "Comentário",
};

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function detalheTexto(acao: string, d: unknown): string | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (acao === "comentario") return String(o.texto ?? "");
  if (acao === "entregue") return `Protocolo: ${o.protocolo}`;
  if (acao === "dispensada" || acao === "justificada") return o.justificativa ? String(o.justificativa) : null;
  if (acao === "voltou_pendente") return `Estava ${o.de}. Motivo: ${o.motivo}`;
  if (acao === "anexo_incluido" || acao === "anexo_excluido" || acao === "envio_cancelado") return String(o.arquivo ?? "");
  if (acao === "responsavel_alterado") return o.lote ? "Alteração em lote" : o.de ? `Antes: ${o.de}` : null;
  if (acao === "anexo_enviado") return o.whatsapp ? `WhatsApp: ${(o.whatsapp as string[]).join(", ")}` : `Para: ${(o.para as string[] | undefined)?.join(", ")}`;
  if (acao === "envio_falhou") return String(o.erro ?? "");
  if (acao === "prazo_alterado") {
    const a = o.antes as Record<string, string>, b = o.depois as Record<string, string>;
    return `Técnico ${dataCurta(a?.tecnico)} → ${dataCurta(b?.tecnico)} · Legal ${dataCurta(a?.legal)} → ${dataCurta(b?.legal)}`;
  }
  return null;
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

export default async function DemandaPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessao();
  const { id } = await params;
  const d = await obterDemandaDetalhe(s, Number(id));
  if (!d) notFound();
  const waApi = await whatsappConfigurado(s.escritorioId);
  const [waContatos, waEnvios] = await Promise.all([
    db.select({ id: t.contatos.id, nome: t.contatos.nome, whatsapp: t.contatos.whatsapp, recebeWhatsapp: t.contatos.recebeWhatsapp }).from(t.contatos).where(and(eq(t.contatos.empresaId, d.empresaId), isNotNull(t.contatos.whatsapp))),
    db
      .select({ id: t.whatsappEnvios.id, createdAt: t.whatsappEnvios.createdAt, telefone: t.whatsappEnvios.telefone, status: t.whatsappEnvios.status, erro: t.whatsappEnvios.erro, contato: t.contatos.nome })
      .from(t.whatsappEnvios)
      .leftJoin(t.contatos, eq(t.contatos.id, t.whatsappEnvios.contatoId))
      .where(eq(t.whatsappEnvios.demandaId, d.id))
      .orderBy(desc(t.whatsappEnvios.id))
      .limit(20),
  ]);
  const visual: StatusVisual = estaAtrasada(d.status, d.prazoLegal, hojeIso()) ? "atrasada" : (d.status as StatusVisual);
  const aberta = estaAberta(d.status);
  const [[cfg], usuarios] = await Promise.all([
    db.select({ envioPadrao: t.configuracoes.envioPadrao }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1),
    s.perm.alterarPrazos ? listarUsuariosAtivos(s) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-4">
      <Link href="/entregas" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Lista de entregas
      </Link>

      <header className="space-y-1 rounded-lg bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold">{d.obrigacao}</h1>
          <StatusBadge status={visual} multa={d.passivelMulta} />
          {d.avulsa && <span className="rounded-pill bg-surface-hover px-2 py-0.5 text-xs text-text-muted">Avulsa</span>}
        </div>
        <p className="text-sm">
          <Link href={`/empresas/${d.empresaId}`} className="text-link hover:underline">{d.empresa}</Link>{" "}
          <span className="text-text-muted">[{d.codigoInterno ?? "—"}] {formatarDocumento(d.cnpjCpf)}</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 pt-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div><dt className="text-xs text-text-muted">Competência</dt><dd>{competencia(d.competencia, d.competenciaRef)}</dd></div>
          <div><dt className="text-xs text-text-muted">Prazo técnico</dt><dd>{dataCurta(d.prazoTecnico)}</dd></div>
          <div><dt className="text-xs text-text-muted">Prazo legal</dt><dd>{dataCurta(d.prazoLegal)}{d.prazoAlterado && <span className="text-xs text-text-muted"> (alterado)</span>}</dd></div>
          <div><dt className="text-xs text-text-muted">Departamento</dt><dd>{d.departamento}</dd></div>
          <div><dt className="text-xs text-text-muted">Responsável</dt><dd>{d.responsavel ?? "—"}</dd></div>
          <div><dt className="text-xs text-text-muted">Protocolo</dt><dd>{d.protocolo ?? "—"}</dd></div>
        </dl>
        {d.status === "entregue" && d.entregueEm && (
          <p className="text-xs text-text-muted">Entregue por {d.entreguePor ?? "—"} em {dataHora.format(d.entregueEm)}</p>
        )}
        {d.status === "dispensada" && d.dispensadaEm && (
          <p className="text-xs text-text-muted">
            Dispensada por {d.dispensadaPor ?? "—"} em {dataHora.format(d.dispensadaEm)}{d.justificativa ? ` — ${d.justificativa}` : ""}
          </p>
        )}
        {d.status === "justificada" && d.justificativa && (
          <p className="text-xs text-text-muted">Atraso justificado: {d.justificativa}</p>
        )}
        {d.comentarioPadrao && (
          <details className="pt-2 text-sm">
            <summary className="cursor-pointer text-text-muted">Instruções da obrigação</summary>
            <p className="mt-2 whitespace-pre-wrap">{d.comentarioPadrao}</p>
          </details>
        )}
      </header>

      {aberta && !d.exigirRobo && (
        <Secao titulo="Dar baixa">
          <BaixaForm id={d.id} destinatarios={d.destinatarios.map((c) => c.email!)} envioPadrao={cfg?.envioPadrao ?? "nao"} />
        </Secao>
      )}
      {aberta && d.exigirRobo && (
        <p className="rounded-lg bg-surface p-5 text-sm text-text-muted shadow-sm">Esta obrigação está marcada para baixa só por automação.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {aberta && (
          <Secao titulo="Justificar atraso">
            <JustificarForm id={d.id} atual={d.status === "justificada" ? d.justificativa : null} />
          </Secao>
        )}
        {aberta && s.podeDispensar !== "nao" && (
          <Secao titulo="Dispensar">
            <DispensaForm id={d.id} exigeJustificativa={s.podeDispensar === "sim_justificativa"} />
          </Secao>
        )}
        {s.perm.alterarPrazos && (
          <Secao titulo="Alterar prazos desta demanda">
            <PrazoForm id={d.id} prazoTecnico={d.prazoTecnico} prazoLegal={d.prazoLegal} />
          </Secao>
        )}
        {s.perm.alterarPrazos && aberta && (
          <Secao titulo="Responsável">
            <ResponsavelForm id={d.id} atual={d.responsavelId} usuarios={usuarios} />
          </Secao>
        )}
        {s.perm.alterarPrazos && !aberta && (
          <Secao titulo="Desfazer">
            <VoltarPendenteForm id={d.id} />
          </Secao>
        )}
      </div>

      {d.anexos.length > 0 && (
        <Secao titulo="Arquivos">
          {waContatos.length > 0 && !waApi && (
            <p className="mb-2 text-xs text-text-muted">
              WhatsApp sem integração configurada: abra a conversa e envie o link do portal.{" "}
              {waContatos.map((c) => (
                <a key={c.id} target="_blank" rel="noopener" className="mr-2 text-link hover:underline" href={`https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Olá, ${c.nome.split(" ")[0]}! A guia ${d.obrigacao} (${competencia(d.competencia, d.competenciaRef)}) da ${d.empresa} está disponível no portal: ${process.env.APP_URL ?? ""}/portal`)}`}>
                  {c.nome} · {formatarTelefone(c.whatsapp!)}
                </a>
              ))}
            </p>
          )}
          <ul className="divide-y divide-border text-sm">
            {d.anexos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
                <a href={`/api/anexos/${a.id}`} className="inline-flex items-center gap-1 text-link hover:underline">
                  <Download className="size-4" aria-hidden /> {a.nomeOriginal}
                </a>
                <span className="text-xs text-text-muted">{(a.tamanhoBytes / 1024).toFixed(0)} KB</span>
                {a.vencimento && <span className="text-xs">Vence {dataCurta(a.vencimento)}</span>}
                {a.envioStatus === "enviado" && <span className="text-xs text-success">Enviado {a.enviadoEm ? dataHora.format(a.enviadoEm) : ""}</span>}
                {a.envioStatus === "na_fila" && (
                  <span className="text-xs text-warning">
                    Na fila ({a.envio === "agendado" ? "horário do departamento" : "junto com o próximo envio"}){a.envioErro ? ` — última tentativa falhou: ${a.envioErro}` : ""}
                  </span>
                )}
                {a.envioStatus === "falhou" && <span className="text-xs text-danger">Falha no envio: {a.envioErro}</span>}
                {a.lidoEm && <span className="text-xs text-success">Aberto pelo cliente em {dataHora.format(a.lidoEm)}</span>}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  {d.destinatarios.length > 0 && a.envioStatus !== "na_fila" && <EnviarAnexoButton anexoId={a.id} />}
                  {waApi && waContatos.some((c) => c.recebeWhatsapp) && <WhatsappButton anexoId={a.id} />}
                  <AnexoAcoes
                    anexoId={a.id}
                    naFila={a.envioStatus === "na_fila" || a.envioStatus === "falhou"}
                    podeExcluir={a.envioStatus !== "enviado" || s.perm.alterarPrazos}
                  />
                </span>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      {waEnvios.length > 0 && (
        <Secao titulo="Envios pelo WhatsApp">
          <ul className="divide-y divide-border text-xs">
            {waEnvios.map((w) => (
              <li key={w.id} className="flex flex-wrap gap-3 py-1.5">
                <span className="w-28 text-text-muted">{dataHora.format(w.createdAt)}</span>
                <span>{w.contato ?? formatarTelefone(w.telefone)}</span>
                <span className={w.status === "enviado" ? "text-success" : "text-danger"}>{w.status === "enviado" ? "enviado" : `falhou: ${w.erro}`}</span>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      <Secao titulo="Histórico">
        <ComentarioForm id={d.id} />
        {d.eventos.length === 0 ? (
          <p className="text-sm text-text-muted">Sem movimentações ainda.</p>
        ) : (
          <ol className="space-y-3 border-l-2 border-border pl-4">
            {d.eventos.map((ev) => (
              <li key={ev.id} className="text-sm">
                <div>
                  <span className="font-semibold">{rotuloAcao[ev.acao] ?? ev.acao}</span>
                  <span className="text-text-muted"> · {ev.usuario ?? "Sistema"} · </span>
                  <time dateTime={ev.createdAt.toISOString()} className="text-text-muted">{dataHora.format(ev.createdAt)}</time>
                </div>
                {detalheTexto(ev.acao, ev.detalhe) && <p className="text-text-muted">{detalheTexto(ev.acao, ev.detalhe)}</p>}
              </li>
            ))}
          </ol>
        )}
      </Secao>
    </div>
  );
}
