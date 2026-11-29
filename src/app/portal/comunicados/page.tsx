import { exigirSessaoPortal } from "@/data/portal";
import { comunicadosDoPortal, marcarComunicadosLidos } from "@/data/comunicados";
import { dataCurta } from "@/lib/formato";

export const metadata = { title: "Comunicados" };

export default async function ComunicadosPortal() {
  const s = await exigirSessaoPortal();
  const lista = await comunicadosDoPortal(s);
  // abrir a página conta como leitura (o "novo" aparece só nesta visita)
  await marcarComunicadosLidos(s, lista.filter((c) => !c.lido).map((c) => c.id));
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Comunicados do escritório</h1>
      {lista.length === 0 && <p className="text-sm text-text-muted">Nenhum comunicado no momento.</p>}
      {lista.map((c) => (
        <article key={c.id} className="space-y-2 rounded-lg bg-surface p-5 shadow-sm">
          <header className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">{c.fixado ? "📌 " : ""}{c.titulo}</h2>
            {!c.lido && <span className="rounded-pill bg-status-pendente-bg px-2 py-0.5 text-[11px] text-status-pendente-fg">novo</span>}
            <span className="ml-auto text-xs text-text-muted">{dataCurta(c.publicarEm)}</span>
          </header>
          <p className="whitespace-pre-wrap text-sm">{c.texto}</p>
        </article>
      ))}
    </div>
  );
}
