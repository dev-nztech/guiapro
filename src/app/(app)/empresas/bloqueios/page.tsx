import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { BloquearForm, Desbloquear } from "./forms";

export const metadata = { title: "E-mails bloqueados" };
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function Bloqueios() {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  const lista = await db.select().from(t.emailBloqueados).where(eq(t.emailBloqueados.escritorioId, s.escritorioId)).orderBy(asc(t.emailBloqueados.email));
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href="/empresas" className="text-sm text-link hover:underline">‹ Empresas</Link>
        <h1 className="text-lg font-semibold">E-mails bloqueados</h1>
        <p className="text-sm text-text-muted">Nenhum e-mail do sistema (guias, lembretes, avisos) é enviado para estes endereços, mesmo que estejam nos contatos. Para parar todos os envios de uma empresa, marque "Não enviar e-mails a esta empresa" no cadastro dela.</p>
      </div>
      {s.perm.empresas >= 2 && <section className="rounded-lg bg-surface p-5 shadow-sm"><BloquearForm /></section>}
      <section className="rounded-lg bg-surface p-4 shadow-sm">
        {lista.length === 0 ? <p className="text-sm text-text-muted">Nenhum e-mail bloqueado.</p> : (
          <ul className="divide-y divide-border text-sm">
            {lista.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-semibold">{b.email}</span>
                <span className="text-xs text-text-muted">{b.motivo ?? ""} · desde {dataHora.format(b.createdAt)}</span>
                {s.perm.empresas >= 2 && <span className="ml-auto"><Desbloquear id={b.id} /></span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
