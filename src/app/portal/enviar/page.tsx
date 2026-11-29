import { exigirSessaoPortal } from "@/data/portal";
import { cobrancasAbertasDaEmpresa, rotuloComp } from "@/lib/docs-servico";
import { dataCurta } from "@/lib/formato";
import { hojeIso } from "@/data/sessao";
import { EnviarDocForm } from "../../envio/[token]/form";

export default async function EnviarPortal() {
  const s = await exigirSessaoPortal();
  const itens = await cobrancasAbertasDaEmpresa(s.escritorioId, s.empresaId);
  const hoje = hojeIso();
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Documentos a enviar</h1>
      {itens.length === 0 ? (
        <p className="rounded-lg bg-surface p-6 text-center text-sm shadow-sm">Nenhum documento pendente.</p>
      ) : (
        <ul className="space-y-3">
          {itens.map((c) => (
            <li key={c.id} className="space-y-2 rounded-lg bg-surface p-4 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{c.nome}</span>
                <span className={`text-xs ${c.vencimento < hoje ? "font-semibold text-danger" : "text-text-muted"}`}>{rotuloComp(c.competencia)} · até {dataCurta(c.vencimento)}</span>
              </div>
              {c.descricao && <p className="text-xs text-text-muted">{c.descricao}</p>}
              {c.status === "recusado" && <p className="rounded bg-status-atrasada-bg px-2 py-1 text-xs text-status-atrasada-fg">Reenviar: {c.motivo ?? "recusado"}</p>}
              <EnviarDocForm cobrancaId={c.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
