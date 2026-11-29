import { Activity, AlertTriangle, CheckCircle2, PauseCircle } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { ROTINAS, situacaoRotinas, VIGIA_PARADO_MIN } from "@/lib/rotinas";
import { AvisosForm, CancelarPedido, PausarRetomar, RodarAgora } from "./forms";

export const metadata = { title: "Rotinas agendadas" };
export const dynamic = "force-dynamic";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" });
const dataHoraCurta = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const COR: Record<string, string> = { ok: "text-success", erro: "text-danger", pulada: "text-warning", pausada: "text-warning", rodando: "text-text-muted" };
const ROTULO: Record<string, string> = { ok: "OK", erro: "Erro", pulada: "Pulada", pausada: "Pausada", rodando: "Rodando" };

function duracao(inicio: Date, fim: Date | null) {
  if (!fim) return "—";
  const s = (fim.getTime() - inicio.getTime()) / 1000;
  return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

function haQuanto(d: Date) {
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 172800) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} dias`;
}

export default async function Rotinas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigirPermissao((p) => p.configuracoes);
  const sp = await searchParams;
  const { ultimas, sucesso, pausas, cfg, pedidos, atrasadas } = await situacaoRotinas();
  const filtro = sp.rotina && ROTINAS[sp.rotina] ? sp.rotina : "";
  const historico = ultimas.filter((u) => !filtro || u.rotina === filtro).slice(0, 100);
  const pausaDe = new Map(pausas.map((p) => [p.rotina, p]));
  const vigiaOk = cfg.vigiaEm && Date.now() - cfg.vigiaEm.getTime() <= VIGIA_PARADO_MIN * 60_000;
  const urlSaude = `${(process.env.APP_URL || process.env.AUTH_URL || "https://seu-servidor").replace(/\/$/, "")}/api/saude${process.env.SAUDE_TOKEN ? "?token=…" : ""}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-text-muted">Sistema › Rotinas agendadas</p>
          <h1 className="text-lg font-semibold">Rotinas agendadas</h1>
          <p className="max-w-3xl text-sm text-text-muted">Rodam sozinhas pelo cron do contêiner <code>rotinas</code>. Aqui dá para acompanhar, rodar uma rotina na hora, pausar por um tempo e escolher quem recebe os avisos. Os horários ficam no <code>docker/crontab</code> (README, seção 4).</p>
        </div>
        <div className={`flex items-center gap-3 rounded-lg px-4 py-3 shadow-sm ${vigiaOk ? "bg-surface" : "bg-status-atrasada-bg text-status-atrasada-fg"}`}>
          {vigiaOk ? <Activity className="size-5 text-success" aria-hidden /> : <AlertTriangle className="size-5" aria-hidden />}
          <div className="text-sm leading-tight">
            <div className="font-semibold">{vigiaOk ? "Agendador ativo" : cfg.vigiaEm ? "Agendador parado" : "Agendador ainda não rodou"}</div>
            <div className={`text-xs ${vigiaOk ? "text-text-muted" : ""}`}>
              {cfg.vigiaEm ? `último sinal há ${haQuanto(cfg.vigiaEm)}` : "nenhum sinal do contêiner de rotinas"}
              {!vigiaOk && " · \"Rodar agora\" e os avisos de atraso dependem dele"}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-surface-alt text-left text-xs">
            <tr><th className="p-3">Rotina</th><th className="p-3">Quando</th><th className="p-3">Último sucesso</th><th className="p-3">Última execução</th><th className="p-3">Ações</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {Object.entries(ROTINAS).map(([nome, info]) => {
              const ok = sucesso.get(nome) ?? null;
              const ult = ultimas.find((u) => u.rotina === nome);
              const pausa = pausaDe.get(nome);
              const atrasada = atrasadas.includes(nome);
              return (
                <tr key={nome} className="align-top">
                  <td className="p-3">
                    <a href={`/rotinas?rotina=${nome}#historico`} className="font-semibold text-link hover:underline">{info.titulo}</a>
                    <div className="font-mono text-xs text-text-muted">{nome}</div>
                    {pausa && (
                      <div className="mt-1.5 inline-flex max-w-xs items-start gap-1.5 rounded-md bg-status-pendente-bg px-2 py-1 text-xs text-status-pendente-fg">
                        <PauseCircle className="mt-px size-3.5 shrink-0" aria-hidden />
                        <span>Pausada até {dataHoraCurta.format(pausa.ate)}: {pausa.motivo}</span>
                      </div>
                    )}
                  </td>
                  <td className="p-3">{info.quando}<div className="font-mono text-xs text-text-muted">{info.cron}</div></td>
                  <td className="p-3">
                    {ok ? <span className="inline-flex items-center gap-1.5">{!atrasada && <CheckCircle2 className="size-3.5 text-success" aria-hidden />}{dataHora.format(ok)}</span> : <span className="text-text-muted">nunca</span>}
                    {atrasada && <div className="text-xs font-semibold text-danger">em atraso (esperado a cada {info.alertaAposHoras >= 48 ? `${Math.round(info.alertaAposHoras / 24)} dias` : `${info.alertaAposHoras} h`})</div>}
                    {info.alertaAposHoras === 0 && <div className="text-xs text-text-muted">opcional</div>}
                  </td>
                  <td className="p-3">{ult ? <><span className={`font-semibold ${COR[ult.status]}`}>{ROTULO[ult.status]}</span> <span className="text-xs text-text-muted">{dataHora.format(ult.inicio)}</span></> : <span className="text-text-muted">—</span>}</td>
                  <td className="w-[22rem] space-y-2 p-3">
                    <RodarAgora rotina={nome} titulo={info.titulo} enviaEmail={info.enviaEmail} pausada={Boolean(pausa)} />
                    <PausarRetomar rotina={nome} pausada={Boolean(pausa)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pedidos.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Pedidos "Rodar agora" (últimos 7 dias)</h2>
          <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-surface-alt text-left text-xs"><tr><th className="p-3">Pedido em</th><th className="p-3">Rotina</th><th className="p-3">Por</th><th className="p-3">Situação</th><th className="p-3" /></tr></thead>
              <tbody className="divide-y divide-border">
                {pedidos.map(({ p, quem, execStatus }) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap p-3">{dataHora.format(p.pedidoEm)}</td>
                    <td className="p-3">{ROTINAS[p.rotina]?.titulo ?? p.rotina}</td>
                    <td className="p-3">{quem ?? "—"}</td>
                    <td className="p-3">
                      {p.status === "pendente" && <span className="text-warning">Aguardando o agendador (até 1 min)</span>}
                      {p.status === "cancelado" && <span className="text-text-muted">Cancelado</span>}
                      {p.status === "iniciado" && !execStatus && <span className="text-text-muted">Iniciando…</span>}
                      {p.status === "iniciado" && execStatus && <span className={`font-semibold ${COR[execStatus]}`}>{ROTULO[execStatus]}</span>}
                    </td>
                    <td className="p-3 text-right">{p.status === "pendente" && <CancelarPedido id={p.id} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section id="historico" className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-semibold">Histórico{filtro ? `: ${ROTINAS[filtro].titulo}` : " (últimas 100)"}</h2>
          {filtro && <a href="/rotinas#historico" className="text-sm text-link hover:underline">ver todas</a>}
        </div>
        <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-surface-alt text-left text-xs"><tr><th className="p-3">Início</th><th className="p-3">Rotina</th><th className="p-3">Situação</th><th className="p-3">Duração</th><th className="p-3">Resultado</th></tr></thead>
            <tbody className="divide-y divide-border">
              {historico.map((u) => (
                <tr key={u.id} className="align-top">
                  <td className="whitespace-nowrap p-3">{dataHora.format(u.inicio)}<div className="text-xs text-text-muted">{u.host}</div></td>
                  <td className="p-3">{ROTINAS[u.rotina]?.titulo ?? u.rotina}</td>
                  <td className={`p-3 font-semibold ${COR[u.status]}`}>{ROTULO[u.status]}</td>
                  <td className="whitespace-nowrap p-3">{duracao(u.inicio, u.fim)}</td>
                  <td className="p-3 text-xs">{u.resumo}{u.erro && <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-surface-alt p-2 text-danger">{u.erro}</pre>}</td>
                </tr>
              ))}
              {!historico.length && <tr><td colSpan={5} className="p-4 text-text-muted">Nenhuma execução registrada ainda. As rotinas aparecem aqui quando o cron do servidor rodar, ou ao usar "Rodar agora".</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="font-semibold">Avisos por e-mail</h2>
          <p className="text-sm text-text-muted">Erro: um e-mail a cada falha. Atraso: um e-mail quando a rotina passa do intervalo esperado sem sucesso, e outro quando volta ao normal (sem repetir).</p>
          <AvisosForm emails={cfg.alertaEmails ?? ""} erro={cfg.alertaErro} atraso={cfg.alertaAtraso} envPadrao={Boolean(process.env.ALERTA_EMAIL)} />
        </div>
        <div className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="font-semibold">Monitoramento externo</h2>
          <p className="text-sm text-text-muted">
            Os avisos acima saem do próprio servidor: se o servidor, o contêiner de rotinas ou o e-mail pararem, ninguém é avisado. Para cobrir isso, aponte um monitor externo (Uptime Kuma, Healthchecks.io, Zabbix…) para:
          </p>
          <code className="block break-all rounded-md bg-surface-alt px-3 py-2 font-mono text-xs">{urlSaude}</code>
          <ul className="list-disc space-y-1 pl-5 text-sm text-text-muted">
            <li>Responde <strong>200</strong> quando banco, agendador e rotinas estão em dia, e <strong>503</strong> quando algo parou (o corpo diz o quê).</li>
            <li>Rotina pausada de propósito não derruba a saúde.</li>
            <li>Para exigir senha no endereço, defina <code>SAUDE_TOKEN</code> no servidor e use <code>?token=</code>.</li>
            <li>Configure o monitor para checar a cada 5 minutos e alertar após 2 falhas seguidas.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
