"use client";
import { useActionState, useState } from "react";
import { CalendarCheck2, FileCheck2, ShieldCheck } from "lucide-react";
import { entrar, entrarComMicrosoft } from "./actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { AssinaturaNZ, MarcaGuiaPro } from "@/components/marca";

const DESTAQUES = [
  { Icone: CalendarCheck2, titulo: "Prazos sob controle", texto: "Todas as obrigações dos clientes, com alertas antes do vencimento." },
  { Icone: FileCheck2, titulo: "Guias entregues", texto: "Envio automático, confirmação de leitura e portal do cliente." },
  { Icone: ShieldCheck, titulo: "Seguro", texto: "Permissões por usuário, verificação em duas etapas e histórico completo." },
];

/** Logotipo da Microsoft (quatro quadrados), como pedem as regras de marca para o botão "Entrar com Microsoft". */
function LogoMicrosoft() {
  return (
    <svg viewBox="0 0 21 21" className="size-[18px]" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

function BotaoMicrosoft({ id, rotulo }: { id: number; rotulo: string }) {
  const [, acao, indo] = useActionState(async () => { await entrarComMicrosoft(id); return null; }, null);
  return (
    <form action={acao}>
      <Button type="submit" variante="secondary" tamanho="lg" carregando={indo} className="w-full gap-3">
        <LogoMicrosoft /> {rotulo}
      </Button>
    </form>
  );
}

export function LoginForm({ microsoft, erroExterno }: { microsoft: { id: number; rotulo: string }[]; erroExterno?: string }) {
  const [estado, acao, enviando] = useActionState(entrar, null);
  const erro = estado?.erro;
  // controlados: o React limpa o formulário depois da ação, e o 2º envio (com o código) precisa de login e senha
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  return (
    <main className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className="relative hidden overflow-hidden bg-[linear-gradient(150deg,#0B3F82_0%,#0658AF_45%,#0B1B33_100%)] p-12 text-white lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full bg-white/5" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-20 size-[26rem] rounded-full bg-[#5DB31F]/10" />
        <MarcaGuiaPro sobreEscuro tamanho="lg" />
        <div className="relative mt-auto max-w-md space-y-8">
          <h2 className="text-[32px] font-bold leading-tight tracking-[-0.025em]">A rotina do escritório contábil, no prazo e sem planilhas.</h2>
          <ul className="space-y-5">
            {DESTAQUES.map(({ Icone, titulo, texto }) => (
              <li key={titulo} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Icone className="size-5" aria-hidden /></span>
                <span><strong className="block text-[15px]">{titulo}</strong><span className="text-sm text-white/75">{texto}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <AssinaturaNZ sobreEscuro className="relative mt-12 !text-white/70" />
      </section>

      <section className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 lg:hidden"><MarcaGuiaPro tamanho="lg" /></div>
          {erroExterno && !estado && <p role="alert" className="mb-5 rounded-lg bg-status-atrasada-bg p-3 text-sm text-status-atrasada-fg">{erroExterno}</p>}
          <form action={acao} className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-[26px] font-bold tracking-[-0.02em]">{estado?.pedirCodigo ? "Verificação em duas etapas" : "Bem-vindo de volta"}</h1>
              <p className="text-sm text-text-muted">{estado?.pedirCodigo ? "Digite o código de 6 dígitos do seu aplicativo autenticador." : "Entre com seu login para acessar o GuiaPro."}</p>
            </div>
            {/* os campos ficam montados ao pedir o código, para o navegador reenviar login e senha */}
            <div className={estado?.pedirCodigo ? "sr-only" : "space-y-4"}>
              <Field label="Login" htmlFor="email">
                <Input id="email" name="email" type="text" autoComplete="username" required autoFocus={!estado?.pedirCodigo} value={login} onChange={(e) => setLogin(e.target.value)} className="h-11" />
              </Field>
              <Field label="Senha" htmlFor="password" erro={estado?.pedirCodigo ? undefined : erro}>
                <Input id="password" name="password" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} className="h-11" />
              </Field>
            </div>
            {estado?.pedirCodigo && (
              <Field label="Código de verificação" htmlFor="codigo" erro={erro}>
                <Input id="codigo" name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus className="h-12 text-center font-mono text-lg tracking-[0.4em]" />
              </Field>
            )}
            <Button type="submit" tamanho="lg" carregando={enviando} className="w-full">Entrar</Button>
          </form>
          {microsoft.length > 0 && !estado?.pedirCodigo && (
            <div className="mt-5 space-y-5">
              <div className="flex items-center gap-3 text-xs text-text-muted" aria-hidden>
                <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
              </div>
              {microsoft.map((m) => <BotaoMicrosoft key={m.id} id={m.id} rotulo={m.rotulo} />)}
            </div>
          )}
          <div className="mt-10 flex items-center justify-between border-t border-border pt-5 lg:hidden">
            <AssinaturaNZ />
          </div>
          <p className="mt-10 hidden text-center text-xs text-text-muted lg:block">© {new Date().getFullYear()} GuiaPro · Todos os direitos reservados</p>
        </div>
      </section>
    </main>
  );
}
