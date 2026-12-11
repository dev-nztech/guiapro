"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmar } from "@/components/ui/confirmacao";
import { Field, Input } from "@/components/ui/field";
import { formatarTelefone } from "@/lib/telefone";
import { alternarRecebeGuias, alternarRecebeWhatsapp, bloquearPortal, liberarPortal, removerContato, salvarContato } from "./contatos-actions";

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
  departamentoIds: number[];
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
          onClick={async () => {
            if (c.portalAtivo && !(await confirmar({ titulo: "Nova senha do portal", mensagem: `Gerar uma senha nova para ${c.nome}? A atual deixa de funcionar.`, confirmar: "Gerar nova senha" }))) return;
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
  const [estado, acao, salvando] = useActionState(salvarContato, null);
  const [pendente, iniciar] = useTransition();
  const [editando, setEditando] = useState<Contato | null>(null);
  const [novo, setNovo] = useState(false);
  const aberto = novo || editando != null;
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) {
      ref.current?.reset();
      setEditando(null);
      setNovo(false);
    }
  }, [estado]);
  const focarFormulario = () =>
    requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      ref.current?.querySelector<HTMLInputElement>("#c_nome")?.focus();
    });
  const fechar = () => {
    setEditando(null);
    setNovo(false);
  };
  const editar = (c: Contato) => {
    setNovo(false);
    setEditando(c);
    focarFormulario();
  };
  const e = estado?.erros ?? {};

  return (
    <section className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Contatos da empresa</h2>
        {!aberto && (
          <Button type="button" variante="primary" tamanho="sm" onClick={() => { setNovo(true); focarFormulario(); }}>
            <Plus aria-hidden /> Novo contato
          </Button>
        )}
      </div>
      {contatos.length === 0 ? (
        <p className="text-sm text-text-muted">Nenhum contato. Use “Novo contato” para cadastrar ao menos um com e-mail e enviar guias.</p>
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
                <td className="py-2">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      className="grid size-7 place-items-center rounded-md text-text-muted hover:text-link"
                      aria-label={`Editar ${c.nome}`}
                      title="Editar contato"
                      disabled={pendente}
                      onClick={() => editar(c)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="grid size-7 place-items-center rounded-md text-text-muted hover:text-danger"
                      aria-label={`Remover ${c.nome}`}
                      title="Remover contato"
                      disabled={pendente}
                      onClick={() => iniciar(() => removerContato(empresaId, c.id))}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {aberto && (
      <form
        ref={ref}
        key={editando?.id ?? "novo"}
        action={acao}
        className={`grid items-end gap-3 border-t pt-4 md:grid-cols-6 rounded-md bg-surface-alt p-3 ${editando ? "border-link" : "border-border"}`}
      >
        <input type="hidden" name="empresaId" value={empresaId} />
        {editando && <input type="hidden" name="contatoId" value={editando.id} />}
        <p className="text-sm font-semibold md:col-span-6">{editando ? `Editando o contato ${editando.nome}` : "Novo contato"}</p>
        <Field label="Nome" htmlFor="c_nome" erro={e.nome}><Input id="c_nome" name="nome" required defaultValue={editando?.nome ?? ""} /></Field>
        <Field label="Cargo" htmlFor="c_cargo"><Input id="c_cargo" name="cargo" defaultValue={editando?.cargo ?? ""} /></Field>
        <Field label="E-mail" htmlFor="c_email" erro={e.email}><Input id="c_email" name="email" type="email" defaultValue={editando?.email ?? ""} /></Field>
        <Field label="Telefone" htmlFor="c_tel"><Input id="c_tel" name="telefone" type="tel" inputMode="tel" autoComplete="off" defaultValue={editando?.telefone ?? ""} /></Field>
        <Field label="Celular (WhatsApp)" htmlFor="c_wa" erro={e.whatsapp}>
          <Input id="c_wa" name="whatsapp" inputMode="tel" placeholder="(14) 99999-9999" defaultValue={editando?.whatsapp ? formatarTelefone(editando.whatsapp) : ""} />
        </Field>
        <div className="flex flex-col gap-1 pb-1 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="recebeGuias" defaultChecked={editando ? editando.recebeGuias : true} /> Recebe guias por e-mail</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="recebeWhatsapp" defaultChecked={editando?.recebeWhatsapp ?? false} /> Recebe pelo WhatsApp</label>
        </div>
        <div className="flex gap-2 md:col-span-2 md:col-start-5 md:justify-end">
          <Button type="button" variante="ghost" onClick={fechar}>Cancelar</Button>
          <Button type="submit" variante="primary" carregando={salvando}>{editando ? "Salvar contato" : "Adicionar contato"}</Button>
        </div>
        <fieldset className="grid gap-x-6 gap-y-2.5 rounded-md border border-border p-4 text-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 md:col-span-6">
          <legend className="px-1 text-xs font-semibold">
            Recebe guias de <span className="font-normal text-text-muted">(nenhum marcado = todos os departamentos)</span>
          </legend>
          {departamentos.map((d) => (
            <label key={d.id} className="flex min-w-0 cursor-pointer items-center gap-2">
              <input type="checkbox" className="interruptor" name="departamentos" value={d.id} defaultChecked={editando?.departamentoIds.includes(d.id) ?? false} /> {d.nome}
            </label>
          ))}
        </fieldset>
        {estado?.msg && <p role="alert" className="text-sm text-danger md:col-span-6">{estado.msg}</p>}
      </form>
      )}
    </section>
  );
}
