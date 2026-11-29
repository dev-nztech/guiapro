import Link from "next/link";
import { cookies } from "next/headers";
import { LogOut, PauseCircle } from "lucide-react";
import { signOut } from "@/auth";
import { exigirSessao } from "@/data/sessao";
import { contarNaoLidas } from "@/data/solicitacoes";
import { AppShell } from "@/components/app-shell";
import { TemaBotao } from "@/components/tema-botao";
import { pausasAtivas, ROTINAS } from "@/lib/rotinas";

function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await exigirSessao();
  const naoLidas = await contarNaoLidas(s);
  const c = await cookies();
  const tema = c.get("tema")?.value === "escuro" ? "escuro" : "claro";
  const recolhido = c.get("menu")?.value === "recolhido";
  const nome = s.nome.replace(/ \(robô\)$/, "");

  const acoes = (
    <>
      <TemaBotao atual={tema} />
      <span className="mx-1.5 h-6 w-px bg-border" aria-hidden />
      <Link href="/perfil" className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2.5 hover:bg-surface-hover" title="Dados do meu perfil">
        <span className="grid size-8 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent" aria-hidden>{iniciais(nome)}</span>
        <span className="hidden flex-col leading-tight sm:flex">
          <span className="max-w-40 truncate text-[13px] font-semibold text-text">{nome}</span>
          <span className="text-[11px] text-text-muted">{s.papel === "admin" ? "Administrador" : "Colaborador"}</span>
        </span>
      </Link>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      >
        <button className="grid size-9 place-items-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-danger" aria-label="Sair" title="Sair">
          <LogOut className="size-[18px]" aria-hidden />
        </button>
      </form>
    </>
  );

  // rotina pausada: faixa para os administradores, para ninguém esquecer
  const pausas = s.perm.configuracoes ? await pausasAtivas().catch(() => []) : [];
  const aviso = pausas.length ? (
    <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[#F3D27A] bg-status-pendente-bg px-4 py-2 text-[13px] text-status-pendente-fg md:px-8 print:hidden">
      <PauseCircle className="size-4 shrink-0" aria-hidden />
      <strong>{pausas.length === 1 ? "Rotina pausada:" : `${pausas.length} rotinas pausadas:`}</strong>
      <span>{pausas.map((p) => `${ROTINAS[p.rotina]?.titulo ?? p.rotina} até ${p.ate.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}`).join(" · ")}</span>
      <Link href="/rotinas" className="ml-auto font-semibold underline underline-offset-2">Ver rotinas</Link>
    </div>
  ) : null;

  return (
    <AppShell perm={s.perm} naoLidas={naoLidas} recolhidoInicial={recolhido} acoes={acoes} aviso={aviso}>
      {children}
    </AppShell>
  );
}
