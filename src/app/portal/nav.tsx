"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/portal", rotulo: "Início" },
  { href: "/portal/documentos", rotulo: "Documentos" },
  { href: "/portal/calendario", rotulo: "Calendário" },
  { href: "/portal/processos", rotulo: "Processos" },
  { href: "/portal/comunicados", rotulo: "Comunicados" },
  { href: "/portal/enviar", rotulo: "Enviar documentos" },
  { href: "/portal/solicitacoes/nova", rotulo: "Nova solicitação" },
  { href: "/portal/senha", rotulo: "Senha" },
];

export function PortalNav({ novos }: { novos: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Portal" className="-mb-px flex gap-1 overflow-x-auto">
      {ABAS.map((a) => {
        const ativo = a.href === "/portal" ? pathname === "/portal" : pathname.startsWith(a.href);
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={ativo ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-[13.5px] font-medium transition-colors ${ativo ? "border-accent text-accent" : "border-transparent text-text-muted hover:border-border hover:text-text"}`}
          >
            {a.rotulo}
            {a.href === "/portal/comunicados" && novos > 0 && <span className="rounded-pill bg-danger px-1.5 text-[10px] font-semibold leading-4 text-on-danger" aria-label={`${novos} novo(s)`}>{novos}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
