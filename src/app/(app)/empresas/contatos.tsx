"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { formatarTelefone } from "@/lib/telefone";
import { adicionarContato, alternarRecebeGuias, alternarRecebeWhatsapp, bloquearPortal, liberarPortal, removerContato } from "./contatos-actions";

interface Contato {
  id: number;
  nome: string;
  cargo: string | null;
  telefone: string | null;
  email: string | null;
  recebeGuias: boolean;
  whatsapp: string | null;
  recebeWhatsapp: boolean;
  departamentos: string[];
  portalAtivo: boolean;
  portalUltimoAcesso: Date | null;
}

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function Portal({ empresaId, c }: { empresaId: number; c: Contato }) {
  const [pend, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ msg: string; senha?: string } | null>(null);
  if (!c.email) return <span className="text-xs text-text-muted">sem e-mail</span>;
  return (
    <div className="space-y-1 text-xs">
      {c.portalAtivo ? (
        <span className="text-success">Liberado{c.portalUltimoAcesso ? ` · último acesso ${dataHora.format(c.portalUltimoAcesso)}` : " · nunca acessou"}</span>
      ) : (
        <span className="text-text-muted">Sem acesso</span>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pend}
          className="text-link hover:underline"
          onClick={() => {
            if (c.portalAtivo && !window.confirm("Gerar uma senha nova? A atual deixa de funcionar.")) return;
            iniciar(async () => setAviso(await liberarPortal(empresaId, c.id)));
          }}
        >
          {c.portalAtivo ? "Nova senha" : "Liberar acesso"}
        </button>
        {c.portalAtivo && (
          <button type="button" disabled={pend} className="text-danger hover:underline" onClick={() => iniciar(() => bloquearPortal(empresaId, c.id))}>
            Bloquear
          </button>
        )}
      </div>
      {aviso && (
        <p role="status" className="rounded bg-status-pendente-bg p-2 text-status-pendente-fg">
          {aviso.msg}
          {aviso.senha && (
            <>
              {" "}Login: <strong>{c.email}</strong> · senha: <strong className="font-mono">{aviso.senha}</strong>
              <br />Repasse ao cliente agora: a senha não aparece de novo. Endereço: {typeof window !== "undefined" ? window.location.origin : ""}/portal
            </>
          )}
        </p>
      )}
    </div>
  );
}

export function Contatos({ empresaId, contatos, departamentos }: { empresaId: number; contatos: Contato[]; departamentos: { id: number; nome: string }[] }) {
  const [estado, acao, salvando] = useActionState(adicionarContato, null);
  const [pendente, iniciar] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  const e = estado?.erros ?? {};

  return (
    <section className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold">Contatos da empresa</h2>
      {contatos.length === 0 ? (
        <p className="text-sm text-text-muted">Nenhum contato. Cadastre ao menos um com e-mail para enviar guias.</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="text-left text-xs text-text-muted">
            <tr>
              <th className="py-1 font-semibold">Nome · Cargo</th>
              <th className="py-1 font-semibold">E-mail · Telefone</th>
              <th className="py-1 font-semibold">Recebe guias</th>
              <th className="py-1 font-semibold">WhatsApp</th>
              <th className="py-1 font-semibold">De quais departamentos</th>
              <th className="py-1 font-semibold">Portal do cliente</th>
              <th className="py-1"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {contatos.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <td className="py-2">{c.nome}<div className="text-xs text-text-muted">{c.cargo}</div></td>
                <td className="py-2">{c.email ?? "—"}<div className="text-xs text-text-muted">{c.telefone}</div></td>
                <td className="py-2">
                  <input
                    type="checkbox"
                    aria-label={`${c.nome} recebe guias`}
                    checked={c.recebeGuias}
                    disabled={pendente || !c.email}
                    onChange={(ev) => iniciar(() => alternarRecebeGuias(empresaId, c.id, ev.target.checked))}
                  />
                </td>
                <td className="py-2 text-xs">
                  {c.whatsapp ? (
                    <label className="flex items-center gap-1">
                      <input type="checkbox" aria-label={`${c.nome} recebe guias pelo WhatsApp`} checked={c.recebeWhatsapp} disabled={pendente} onChange={(ev) => iniciar(() => alternarRecebeWhatsapp(empresaId, c.id, ev.target.checked))} />
                      {formatarTelefone(c.whatsapp)}
                    </label>
                  ) : <span className="text-text-muted">—</span>}
                </td>
                <td className="py-2 text-xs text-text-muted">{c.departamentos.length ? c.departamentos.join(", ") : "Todos"}</td>
                <td className="py-2"><Portal empresaId={empresaId} c={c} /></td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    className="grid size-7 place-items-center rounded-md text-text-muted hover:text-danger"
                    aria-label={`Remover ${c.nome}`}
                    disabled={pendente}
                    onClick={() => iniciar(() => removerContato(empresaId, c.id))}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      <form ref={ref} action={acao} className="grid items-end gap-3 border-t border-border pt-4 md:grid-cols-6">
        <input type="hidden" name="empresaId" value={empresaId} />
        <Field label="Nome" htmlFor="c_nome" erro={e.nome}><Input id="c_nome" name="nome" required /></Field>
        <Field label="Cargo" htmlFor="c_cargo"><Input id="c_cargo" name="cargo" /></Field>
        <Field label="E-mail" htmlFor="c_email" erro={e.email}><Input id="c_email" name="email" type="email" /></Field>
        <Field label="Telefone" htmlFor="c_tel"><Input id="c_tel" name="telefone" type="tel" inputMode="tel" autoComplete="off" /></Field>
        <Field label="Celular (WhatsApp)" htmlFor="c_wa" erro={e.whatsapp}><Input id="c_wa" name="whatsapp" inputMode="tel" placeholder="(14) 99999-9999" /></Field>
        <div className="flex flex-col gap-1 pb-1 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="recebeGuias" defaultChecked /> Recebe guias por e-mail</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="recebeWhatsapp" /> Recebe pelo WhatsApp</label>
        </div>
        <Button type="submit" variante="secondary" carregando={salvando} className="md:col-start-6">Adicionar contato</Button>
        <fieldset className="flex flex-wrap gap-3 text-xs md:col-span-6">
          <legend className="mb-1 font-semibold">Recebe guias de (nenhum marcado = todos os departamentos):</legend>
          {departamentos.map((d) => (
            <label key={d.id} className="flex items-center gap-1">
              <input type="checkbox" name="departamentos" value={d.id} /> {d.nome}
            </label>
          ))}
        </fieldset>
        {estado?.msg && <p role="alert" className="text-sm text-danger md:col-span-6">{estado.msg}</p>}
      </form>
    </section>
  );
}
