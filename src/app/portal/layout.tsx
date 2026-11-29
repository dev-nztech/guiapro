import Link from "next/link";
import { LogOut } from "lucide-react";
import { sessaoPortal, outrosAcessos } from "@/data/portal";
import { contarComunicadosNovos } from "@/data/comunicados";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { TemaBotao } from "@/components/tema-botao";
import { cookies } from "next/headers";
import { sair, trocarEmpresa } from "./actions";
import { PortalNav } from "./nav";
import { AssinaturaNZ, IconeGuiaPro } from "@/components/marca";

export const metadata = { title: "Portal do cliente" };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await sessaoPortal();
  const tema = (await cookies()).get("tema")?.value === "escuro" ? "escuro" : "claro";
  const logo = s ? (await db.select({ l: t.configuracoes.logoPath }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1))[0]?.l : null;
  const [outros, novos] = s ? await Promise.all([outrosAcessos(s), contarComunicadosNovos(s)]) : [[], 0];
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {s && (
        <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pt-3 md:px-6">
            <Link href="/portal" className="inline-flex min-w-0 items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={`/api/logo/${s.escritorioId}`} alt="" className="max-h-9 max-w-36 object-contain" /> : <IconeGuiaPro className="size-8" />}
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold leading-tight">{s.escritorio}</span>
                <span className="block text-xs text-text-muted">Portal do cliente</span>
              </span>
            </Link>
            <div className="flex items-center gap-1.5 text-sm">
              {outros.length > 1 ? (
                <form action={trocarEmpresa} className="flex items-center gap-1.5">
                  <label htmlFor="trocar" className="sr-only">Trocar de empresa</label>
                  <select id="trocar" name="contatoId" defaultValue={s.contatoId} className="h-8.5 max-w-56 rounded-md border border-border-input bg-surface pl-2.5 text-xs">
                    {outros.map((o) => <option key={o.contatoId} value={o.contatoId}>{o.empresa}</option>)}
                  </select>
                  <button className="h-8.5 rounded-md px-2.5 text-xs font-semibold text-link hover:bg-surface-hover">Trocar</button>
                </form>
              ) : (
                <span className="hidden text-xs text-text-muted sm:inline">{s.empresa}</span>
              )}
              <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden />
              <span className="hidden text-[13px] font-medium sm:inline">{s.nome}</span>
              <TemaBotao atual={tema} />
              <form action={sair}>
                <button className="grid size-9 place-items-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-danger" aria-label="Sair" title="Sair"><LogOut className="size-[18px]" aria-hidden /></button>
              </form>
            </div>
          </div>
          <div className="mx-auto max-w-6xl px-2 md:px-4"><PortalNav novos={novos} /></div>
        </header>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-6">{children}</main>
      <footer className="border-t border-border py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-text-muted md:px-6">
          <span className="inline-flex items-center gap-2"><IconeGuiaPro className="size-5" /> Portal GuiaPro</span>
          <AssinaturaNZ />
        </div>
      </footer>
    </div>
  );
}
