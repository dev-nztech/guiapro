import { asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { processoDoToken } from "./actions";
import { EnviarDoc } from "./form";

export const metadata = { title: "Envio de documentos", robots: { index: false } };

export default async function EnvioProcesso({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await processoDoToken(token);
  if (!p)
    return (
      <main className="mx-auto mt-16 max-w-lg rounded-lg bg-surface p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold">Link expirado</h1>
        <p className="mt-2 text-sm text-text-muted">Peça um novo link ao escritório.</p>
      </main>
    );
  const [docs, [cfg]] = await Promise.all([
    db.select().from(t.processoDocs).where(eq(t.processoDocs.processoId, p.id)).orderBy(asc(t.processoDocs.id)),
    db.select({ logo: t.configuracoes.logoPath }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, p.escritorioId)).limit(1),
  ]);
  const pend = docs.filter((d) => d.status === "pendente");
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4 md:p-8">
      <header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cfg?.logo && <img src={`/api/logo/${p.escritorioId}`} alt="" className="mb-2 max-h-12" />}
        <p className="text-sm text-text-muted">{p.escritorio}</p>
        <h1 className="text-lg font-semibold">{p.nome} · {p.empresa}</h1>
        <p className="text-sm text-text-muted">Envie os documentos pedidos pelo escritório. Não precisa de senha.</p>
      </header>
      {pend.length === 0 ? (
        <p className="rounded-lg bg-surface p-6 text-center text-sm shadow-sm">Tudo recebido. Obrigado!</p>
      ) : (
        <ul className="space-y-3">
          {pend.map((d) => (
            <li key={d.id} className="space-y-2 rounded-lg bg-surface p-4 shadow-sm">
              <div className="font-semibold">{d.nome}</div>
              <EnviarDoc token={token} docId={d.id} />
            </li>
          ))}
        </ul>
      )}
      {docs.some((d) => d.status === "recebido") && <p className="text-xs text-text-muted">Já recebidos: {docs.filter((d) => d.status === "recebido").map((d) => d.nome).join(", ")}.</p>}
      <p className="text-xs text-text-muted">PDF, imagem, ZIP, XML, TXT, Word ou Excel, até 30 MB por arquivo.</p>
    </main>
  );
}
