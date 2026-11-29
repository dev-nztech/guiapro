"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import type { Permissoes } from "@/lib/permissoes";
import { AssinaturaNZ, MarcaGuiaPro } from "./marca";
import { SidebarNav } from "./sidebar-nav";

/**
 * Estrutura das telas internas: sidebar (expande/recolhe no desktop, gaveta no celular) + barra superior.
 * A escolha "recolhido" fica num cookie, lido no servidor para a página já abrir do jeito certo.
 */
export function AppShell({ perm, naoLidas, recolhidoInicial, acoes, aviso, children }: { perm: Permissoes; naoLidas: number; recolhidoInicial: boolean; acoes: ReactNode; aviso?: ReactNode; children: ReactNode }) {
  const [recolhido, setRecolhido] = useState(recolhidoInicial);
  const [aberto, setAberto] = useState(false); // gaveta no celular
  const pathname = usePathname();

  useEffect(() => setAberto(false), [pathname]);
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]);

  function alternar() {
    const novo = !recolhido;
    setRecolhido(novo);
    document.cookie = `menu=${novo ? "recolhido" : "expandido"}; path=/; max-age=31536000; samesite=lax`;
  }

  // no celular a gaveta sempre aparece expandida
  const compacto = recolhido && !aberto;

  return (
    <div className="flex min-h-dvh">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Pular para o conteúdo
      </a>

      {aberto && <div className="fixed inset-0 z-30 bg-[#0B1B33]/50 backdrop-blur-[2px] lg:hidden" onClick={() => setAberto(false)} aria-hidden />}

      <aside
        aria-label="Navegação"
        className={`fixed inset-y-0 left-0 z-40 flex w-[var(--sidebar-width)] flex-col border-r border-sidebar-border bg-sidebar transition-[width,transform] duration-200 ease-[var(--motion-ease)] print:hidden lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          aberto ? "translate-x-0 shadow-lg" : "-translate-x-full"
        } ${compacto ? "lg:w-[var(--sidebar-collapsed)]" : ""}`}
      >
        <div className={`flex h-[var(--topbar-height)] shrink-0 items-center ${compacto ? "justify-center" : "justify-between px-5"}`}>
          <a href="/painel" className="rounded-md" aria-label="GuiaPro, ir para o painel">
            <MarcaGuiaPro sobreEscuro compacta={compacto} />
          </a>
          <button type="button" onClick={() => setAberto(false)} className="rounded-md p-1.5 text-sidebar-muted hover:bg-white/5 hover:text-white lg:hidden" aria-label="Fechar menu">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className={`flex-1 overflow-y-auto overflow-x-hidden py-3 [scrollbar-color:rgba(255,255,255,.15)_transparent]`}>
          <SidebarNav perm={perm} naoLidas={naoLidas} recolhido={compacto} />
        </div>

        <div className={`shrink-0 border-t border-sidebar-border p-3 ${compacto ? "flex justify-center" : "space-y-3"}`}>
          <button
            type="button"
            onClick={alternar}
            className={`hidden h-9 items-center rounded-lg text-[13px] text-sidebar-muted transition-colors hover:bg-white/5 hover:text-white lg:flex ${compacto ? "w-10 justify-center" : "w-full gap-3 px-3"}`}
            aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
            aria-expanded={!recolhido}
            title={recolhido ? "Expandir menu" : "Recolher menu"}
          >
            {recolhido ? <PanelLeftOpen className="size-[18px]" aria-hidden /> : <PanelLeftClose className="size-[18px]" aria-hidden />}
            {!compacto && <span>Recolher menu</span>}
          </button>
          {!compacto && <AssinaturaNZ sobreEscuro className="px-3" />}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[var(--topbar-height)] shrink-0 items-center gap-3 border-b border-border bg-surface/85 px-4 backdrop-blur-md print:hidden md:px-6">
          <button type="button" onClick={() => setAberto(true)} className="rounded-md p-2 text-text-muted hover:bg-surface-hover hover:text-text lg:hidden" aria-label="Abrir menu" aria-expanded={aberto}>
            <Menu className="size-5" aria-hidden />
          </button>
          <span className="lg:hidden"><MarcaGuiaPro compacta /></span>
          <div className="ml-auto flex items-center gap-1.5">{acoes}</div>
        </header>
        {aviso}
        <main id="conteudo" className="mx-auto w-full max-w-[var(--content-max)] flex-1 px-4 py-6 md:px-8 md:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
