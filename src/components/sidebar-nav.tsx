"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Bot, Building2, CalendarDays, Clock, FolderInput, Gauge, Inbox, KeyRound, Layers, ListChecks, Megaphone, PiggyBank, ScanText, ScrollText, Settings, ShieldCheck, UserRound, Users, Workflow } from "lucide-react";
import type { Permissoes } from "@/lib/permissoes";

type Secao = "Operação" | "Clientes e documentos" | "Gestão" | "Sistema";
const itens: { href: string; rotulo: string; atalho: string; Icone: typeof ListChecks; pode?: (p: Permissoes) => boolean; secao: Secao }[] = [
  { href: "/painel", rotulo: "Painel", atalho: "F4", Icone: Gauge, secao: "Operação" },
  { href: "/entregas", rotulo: "Lista de entregas", atalho: "F2", Icone: ListChecks, secao: "Operação" },
  { href: "/empresas", rotulo: "Empresas", atalho: "F3", Icone: Building2, pode: (p) => p.empresas >= 1, secao: "Operação" },
  { href: "/obrigacoes", rotulo: "Obrigações", atalho: "F6", Icone: ScrollText, pode: (p) => p.obrigacoes >= 1, secao: "Operação" },
  { href: "/processos", rotulo: "Processos", atalho: "F10", Icone: Workflow, pode: (p) => p.processos >= 1, secao: "Operação" },
  { href: "/solicitacoes", rotulo: "Solicitações", atalho: "", Icone: Inbox, pode: (p) => p.solicitacoes >= 1, secao: "Operação" },
  { href: "/documentos", rotulo: "AC Docs", atalho: "", Icone: FolderInput, pode: (p) => p.documentos >= 1, secao: "Clientes e documentos" },
  { href: "/comunicados", rotulo: "Portal: avisos", atalho: "", Icone: Megaphone, pode: (p) => p.empresas >= 1, secao: "Clientes e documentos" },
  { href: "/certificados", rotulo: "Certificados", atalho: "", Icone: ShieldCheck, pode: (p) => p.empresas >= 1, secao: "Clientes e documentos" },
  { href: "/leitor-guias", rotulo: "Leitor de guias", atalho: "", Icone: ScanText, secao: "Clientes e documentos" },
  { href: "/relatorios", rotulo: "Relatórios", atalho: "", Icone: BarChart3, pode: (p) => p.relatorios, secao: "Gestão" },
  { href: "/apla", rotulo: "Método APLA", atalho: "", Icone: PiggyBank, pode: (p) => p.relatorios && p.verHonorarios, secao: "Gestão" },
  { href: "/usuarios", rotulo: "Usuários e permissões", atalho: "", Icone: Users, pode: (p) => p.usuarios, secao: "Sistema" },
  { href: "/grupos", rotulo: "Grupos de empresas e obrigações", atalho: "", Icone: Layers, pode: (p) => p.empresas >= 2 || p.obrigacoes >= 4, secao: "Sistema" },
  { href: "/configuracoes", rotulo: "Configurações gerais", atalho: "", Icone: Settings, pode: (p) => p.configuracoes || p.departamentos >= 2, secao: "Sistema" },
  { href: "/microsoft365", rotulo: "Microsoft 365", atalho: "", Icone: KeyRound, pode: (p) => p.configuracoes, secao: "Sistema" },
  { href: "/econtinuo", rotulo: "e-Contínuo", atalho: "", Icone: Bot, pode: (p) => p.configuracoes, secao: "Sistema" },
  { href: "/rotinas", rotulo: "Rotinas agendadas", atalho: "", Icone: Clock, pode: (p) => p.configuracoes, secao: "Sistema" },
  { href: "/feriados", rotulo: "Feriados", atalho: "", Icone: CalendarDays, secao: "Sistema" },
  { href: "/perfil", rotulo: "Dados do meu perfil", atalho: "", Icone: UserRound, secao: "Sistema" },
];

export function SidebarNav({ perm, naoLidas = 0, recolhido = false }: { perm: Permissoes; naoLidas?: number; recolhido?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();

  // Atalhos de teclado F2 / F3 / F4 / F6 / F10
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const alvo = itens.find((i) => i.atalho && i.atalho === e.key && (!i.pode || i.pode(perm)));
      if (alvo) {
        e.preventDefault();
        router.push(alvo.href);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, perm]);

  const visiveis = itens.filter((i) => !i.pode || i.pode(perm));
  // dica do menu recolhido: posição fixa, para não ser cortada pela rolagem do menu
  const [dica, setDica] = useState<{ texto: string; y: number } | null>(null);
  useEffect(() => setDica(null), [recolhido, pathname]);
  const mostrar = (texto: string) => (e: { currentTarget: HTMLElement }) => {
    if (!recolhido) return;
    const r = e.currentTarget.getBoundingClientRect();
    setDica({ texto, y: r.top + r.height / 2 });
  };
  return (
    <nav aria-label="Menu principal" className="flex flex-col gap-0.5 px-3">
      {visiveis.map(({ href, rotulo, atalho, Icone, secao }, idx) => {
        const ativo = pathname === href || pathname.startsWith(`${href}/`);
        const novaSecao = idx === 0 || visiveis[idx - 1].secao !== secao;
        const badge = href === "/solicitacoes" && naoLidas > 0;
        return (
          <div key={href}>
            {novaSecao &&
              (recolhido ? (
                idx > 0 && <div className="mx-2 my-3 h-px bg-sidebar-border" aria-hidden />
              ) : (
                <div className={`px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[.08em] text-sidebar-muted/80 ${idx === 0 ? "pt-1" : "pt-5"}`}>{secao}</div>
              ))}
            <Link
              href={href}
              aria-current={ativo ? "page" : undefined}
              aria-label={recolhido ? rotulo : undefined}
              onMouseEnter={mostrar(badge ? `${rotulo} (${naoLidas})` : rotulo)}
              onMouseLeave={() => setDica(null)}
              onFocus={mostrar(rotulo)}
              onBlur={() => setDica(null)}
              className={`group relative flex h-10 items-center rounded-lg text-[13.5px] transition-colors duration-150 ${recolhido ? "justify-center" : "gap-3 px-3"} ${
                ativo ? "bg-sidebar-active font-semibold text-white" : "text-sidebar-muted hover:bg-white/5 hover:text-sidebar-text"
              }`}
            >
              {ativo && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-green" aria-hidden />}
              <span className="relative">
                <Icone className={`size-[18px] ${ativo ? "text-white" : ""}`} aria-hidden />
                {badge && recolhido && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-danger ring-2 ring-sidebar" aria-hidden />}
              </span>
              {!recolhido && <span className="flex-1 truncate">{rotulo}</span>}
              {!recolhido && badge && (
                <span className="rounded-pill bg-danger px-1.5 text-[10px] font-semibold leading-4 text-white" aria-label={`${naoLidas} com resposta nova`}>{naoLidas}</span>
              )}
              {!recolhido && atalho && <kbd className="hidden rounded border border-sidebar-border px-1 font-sans text-[10px] text-sidebar-muted/80 [@media(pointer:fine)]:inline">{atalho}</kbd>}
            </Link>
          </div>
        );
      })}
      {recolhido && dica && (
        <span role="tooltip" style={{ top: dica.y }} className="pointer-events-none fixed left-[calc(var(--sidebar-collapsed)+8px)] z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-[#0F172A] px-2.5 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/10">
          {dica.texto}
        </span>
      )}
    </nav>
  );
}
