import { exigirPermissao } from "@/data/sessao";
import { hojeSP, listarComunicados, listarEventos } from "@/data/comunicados";
import { listarEmpresasAtivas } from "@/data/processos";
import { dataCurta } from "@/lib/formato";
import { ComunicadoForm, EventoForm, ExcluirEvento } from "./forms";

export const metadata = { title: "Comunicados e calendário do portal" };

export default async function ComunicadosPage() {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  const pode = s.perm.empresas >= 2;
  const hoje = hojeSP();
  const ate = `${Number(hoje.slice(0, 4)) + 1}${hoje.slice(4)}`;
  const [comunicados, eventos, empresas] = await Promise.all([listarComunicados(s), listarEventos(s, hoje, ate), listarEmpresasAtivas(s)]);
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold">Comunicados e calendário do portal</h1>
        <p className="text-sm text-text-muted">O que você publica aqui aparece para os clientes no portal: avisos na página inicial e eventos no calendário, junto com os vencimentos das obrigações de cada empresa.</p>
      </div>

      {pode && (
        <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Novo comunicado</h2>
          <ComunicadoForm empresas={empresas} hoje={hoje} />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Publicados ({comunicados.length})</h2>
        {comunicados.length === 0 && <p className="text-sm text-text-muted">Nenhum comunicado ainda.</p>}
        {comunicados.map((c) => {
          const status = c.publicarEm > hoje ? "Agendado" : c.expiraEm && c.expiraEm < hoje ? "Expirado" : "No ar";
          return (
            <details key={c.id} className="rounded-lg bg-surface p-4 shadow-sm">
              <summary className="cursor-pointer text-sm">
                <span className="font-semibold">{c.fixado ? "📌 " : ""}{c.titulo}</span>
                <span className="text-xs text-text-muted"> · {status} · desde {dataCurta(c.publicarEm)}{c.expiraEm ? ` até ${dataCurta(c.expiraEm)}` : ""} · {c.destino === "todas" ? "todas as empresas" : `${c.empresasIds.length} empresa(s)`} · lido por {c.leituras} contato(s){c.autor ? ` · ${c.autor}` : ""}</span>
              </summary>
              <div className="mt-3">
                {pode ? <ComunicadoForm c={c} empresas={empresas} hoje={hoje} /> : <p className="whitespace-pre-wrap text-sm">{c.texto}</p>}
              </div>
            </details>
          );
        })}
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Eventos do calendário (próximos 12 meses)</h2>
        <p className="text-xs text-text-muted">Os vencimentos das obrigações e os feriados nacionais entram sozinhos no calendário do cliente. Aqui vão os eventos extras: datas para enviar documentos, reuniões, avisos de recesso.</p>
        {pode && <EventoForm empresas={empresas} />}
        {eventos.length === 0 ? (
          <p className="text-sm text-text-muted">Nenhum evento futuro.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {eventos.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-20 tabular-nums">{dataCurta(e.data)}</span>
                <span className="font-semibold">{e.titulo}</span>
                <span className="text-xs text-text-muted">{e.empresa ?? "Todas as empresas"}{e.descricao ? ` · ${e.descricao}` : ""}</span>
                {pode && <span className="ml-auto"><ExcluirEvento id={e.id} /></span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
