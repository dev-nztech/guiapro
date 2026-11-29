"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { confirmar2fa, desativar2fa, iniciar2fa, salvarEmailEnvio, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <p role={e.ok ? "status" : "alert"} className={`text-sm ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</p>;
}

export function DuasEtapas({ ativo }: { ativo: boolean }) {
  const [chave, setChave] = useState<Estado>(null);
  const [pend, iniciar] = useTransition();
  const [conf, acaoConf, pendConf] = useActionState(confirmar2fa, null);
  const [desat, acaoDesat, pendDesat] = useActionState(desativar2fa, null);
  return (
    <section className="max-w-xl space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">Verificação em duas etapas</h2>
      {ativo ? (
        <>
          <p className="text-sm text-success">Ativa: o login pede o código do aplicativo autenticador.</p>
          <form action={acaoDesat} className="flex flex-wrap items-end gap-2">
            <Field label="Código atual para desativar" htmlFor="cod-desat"><Input id="cod-desat" name="codigo" inputMode="numeric" maxLength={6} required className="w-32" /></Field>
            <Button type="submit" variante="danger" tamanho="sm" carregando={pendDesat}>Desativar</Button>
          </form>
          <Msg e={desat} />
        </>
      ) : (
        <>
          <p className="text-sm text-text-muted">Protege a conta mesmo se a senha vazar. Use Google Authenticator, Microsoft Authenticator ou Authy no celular.</p>
          {!chave?.segredo ? (
            <Button type="button" variante="secondary" carregando={pend} onClick={() => iniciar(async () => setChave(await iniciar2fa()))}>Ativar</Button>
          ) : (
            <div className="space-y-3 text-sm">
              <ol className="list-decimal space-y-1 pl-5">
                <li>No aplicativo, escolha <em>adicionar conta → inserir chave</em> (ou abra <a href={chave.uri} className="text-link hover:underline">este link</a> no celular).</li>
                <li>Chave: <code className="select-all rounded bg-surface-alt px-2 py-1 font-mono tracking-wider">{chave.segredo.match(/.{1,4}/g)?.join(" ")}</code> · tipo: baseada em tempo.</li>
                <li>Digite abaixo o código de 6 dígitos que aparece.</li>
              </ol>
              <form action={acaoConf} className="flex flex-wrap items-end gap-2">
                <Field label="Código" htmlFor="cod-conf"><Input id="cod-conf" name="codigo" inputMode="numeric" maxLength={6} required className="w-32" /></Field>
                <Button type="submit" variante="primary" tamanho="sm" carregando={pendConf}>Confirmar e ativar</Button>
              </form>
            </div>
          )}
          <Msg e={conf ?? chave} />
        </>
      )}
    </section>
  );
}

export function EmailEnvio({ v }: { v: { smtpHost: string; smtpPorta: number | null; smtpUsuario: string; temSenha: boolean; emailAssinatura: string; emailCco: string } }) {
  const [estado, acao, pend] = useActionState(salvarEmailEnvio, null);
  const [limpar, setLimpar] = useState(false);
  return (
    <form action={acao} className="max-w-xl space-y-3 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">Meu e-mail de envio</h2>
      <p className="text-xs text-text-muted">Opcional. Com o SMTP preenchido, as guias que você enviar saem da sua conta, com o seu nome. Sem ele, saem pela conta do escritório. Gmail: smtp.gmail.com, porta 465 ou 587, com uma senha de app (não a senha normal).</p>
      <input type="hidden" name="limpar" value={limpar ? "1" : "0"} />
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Servidor SMTP" htmlFor="smtpHost"><Input id="smtpHost" name="smtpHost" defaultValue={v.smtpHost} placeholder="smtp.gmail.com" /></Field>
        <Field label="Porta" htmlFor="smtpPorta"><Input id="smtpPorta" name="smtpPorta" type="number" defaultValue={v.smtpPorta ?? ""} placeholder="587" /></Field>
        <Field label="Usuário (e-mail)" htmlFor="smtpUsuario"><Input id="smtpUsuario" name="smtpUsuario" type="email" defaultValue={v.smtpUsuario} /></Field>
      </div>
      <Field label={v.temSenha ? "Senha (em branco = manter a atual)" : "Senha"} htmlFor="smtpSenha" dica="Guardada cifrada"><Input id="smtpSenha" name="smtpSenha" type="password" autoComplete="new-password" /></Field>
      <Field label="Assinatura (vai no fim dos e-mails que você envia)" htmlFor="emailAssinatura"><Textarea id="emailAssinatura" name="emailAssinatura" rows={3} defaultValue={v.emailAssinatura} /></Field>
      <Field label="Cópia oculta (CCO) dos e-mails que você envia" htmlFor="emailCco"><Input id="emailCco" name="emailCco" type="email" defaultValue={v.emailCco} /></Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variante="primary" carregando={pend} onClick={() => setLimpar(false)}>Salvar</Button>
        {v.smtpHost && <Button type="submit" variante="ghost" onClick={() => setLimpar(true)}>Usar o e-mail do escritório</Button>}
      </div>
      <Msg e={estado} />
    </form>
  );
}
