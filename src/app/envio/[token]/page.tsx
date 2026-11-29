import { cobrancasAbertasDaEmpresa, empresaDoLink, rotuloComp } from "@/lib/docs-servico";
import { dataCurta } from "@/lib/formato";
import { hojeIso } from "@/data/sessao";
import { EnviarDocForm } from "./form";

export const metadata = { title: "Envio de documentos", robots: { index: false } };

export default async function EnvioPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = await empresaDoLink(token);
  if (!l)
    return (
      <main className="mx-auto mt-16 max-w-lg rounded-lg bg-surface p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold">Link expirado</h1>
        <p className="mt-2 text-sm text-text-muted">Peça um novo link ao escritório.</p>
      </main>
    );
  const itens = await cobrancasAbertasDaEmpresa(l.escritorioId, l.empresaId);
  const hoje = hojeIso();
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 md:p-8">
      <header>
        <p className="text-sm text-text-muted">{l.escritorio}</p>
        <h1 className="text-lg font-semibold">Documentos pendentes · {l.empresa}</h1>
      </header>
      {itens.length === 0 ? (
        <p className="rounded-lg bg-surface p-6 text-center text-sm shadow-sm">Tudo em dia: nenhum documento pendente. Obrigado!</p>
      ) : (
        <ul className="space-y-3">
          {itens.map((c) => (
            <li key={c.id} className="space-y-2 rounded-lg bg-surface p-4 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{c.nome}</span>
                <span className={`text-xs ${c.vencimento < hoje ? "font-semibold text-danger" : "text-text-muted"}`}>
                  {rotuloComp(c.competencia)} · até {dataCurta(c.vencimento)}
                </span>
              </div>
              {c.descricao && <p className="text-xs text-text-muted">{c.descricao}</p>}
              {c.status === "recusado" && <p className="rounded bg-status-atrasada-bg px-2 py-1 text-xs text-status-atrasada-fg">Reenviar: {c.motivo ?? "o documento anterior foi recusado"}</p>}
              <EnviarDocForm cobrancaId={c.id} token={token} />
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-text-muted">PDF, imagem, ZIP, XML, TXT, Word ou Excel, até 30 MB por arquivo.</p>
    </main>
  );
}
