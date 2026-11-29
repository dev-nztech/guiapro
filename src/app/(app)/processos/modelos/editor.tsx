"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea, inputClasses } from "@/components/ui/field";
import { salvarModelo } from "./actions";

export interface PassoModelo {
  chave: string;
  titulo: string;
  descricao: string;
  diasAposInicio: number;
  responsavelId: number | null;
  pedeAutorizacao: boolean;
  emailCliente: boolean;
  textoEmail: string;
  /** Uma opção por linha. Preenchido = passo de decisão. */
  opcoes: string;
  /** Chave do passo de decisão do qual este depende (caminho alternativo). */
  condChave: string | null;
  condOpcao: string;
  /** outro modelo cujos passos entram logo depois deste */
  subModeloId?: number | null;
}

const listaOpcoes = (txt: string) => txt.split("\n").map((o) => o.trim()).filter(Boolean);

interface Props {
  modelo?: { id: number; nome: string; departamentoId: number | null; descricao: string | null; diasPrevistos: number; ativo: boolean; visivelPortal?: boolean };
  passosIniciais: PassoModelo[];
  departamentos: { id: number; nome: string }[];
  usuarios: { id: number; nome: string }[];
  modelos?: { id: number; nome: string }[];
}

let seq = 0;
const novoPasso = (): PassoModelo => ({ chave: `n${++seq}`, titulo: "", descricao: "", diasAposInicio: 0, responsavelId: null, pedeAutorizacao: false, emailCliente: false, textoEmail: "", opcoes: "", condChave: null, condOpcao: "" });

export function EditorModelo({ modelo, passosIniciais, departamentos, usuarios, modelos = [] }: Props) {
  const [estado, acao, salvando] = useActionState(salvarModelo, null);
  const [passos, setPassos] = useState<PassoModelo[]>(passosIniciais.length ? passosIniciais : [novoPasso()]);
  const router = useRouter();
  useEffect(() => {
    if (estado?.ok && !modelo && estado.id) router.push(`/processos/modelos/${estado.id}`);
  }, [estado, modelo, router]);

  const mudar = (i: number, campo: keyof PassoModelo, valor: unknown) => setPassos((ps) => ps.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)));
  const mover = (i: number, d: -1 | 1) =>
    setPassos((ps) => {
      const n = [...ps];
      const alvo = i + d;
      if (alvo < 0 || alvo >= n.length) return ps;
      [n[i], n[alvo]] = [n[alvo], n[i]];
      return n;
    });
  const e = estado?.erros ?? {};
  const ordemDe = (chave: string | null) => (chave ? passos.findIndex((x) => x.chave === chave) + 1 : 0);

  return (
    <form action={acao} className="space-y-4">
      {modelo && <input type="hidden" name="id" value={modelo.id} />}
      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-4">
        <div className="md:col-span-2">
          <Field label="Nome do modelo" htmlFor="nome" erro={e.nome}>
            <Input id="nome" name="nome" defaultValue={modelo?.nome} required placeholder="Ex.: Abertura de empresa" />
          </Field>
        </div>
        <Field label="Departamento" htmlFor="departamentoId">
          <select id="departamentoId" name="departamentoId" defaultValue={modelo?.departamentoId ?? ""} className={inputClasses}>
            <option value="">—</option>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </Field>
        <Field label="Dias previstos" htmlFor="diasPrevistos" dica="Dias corridos do início até a conclusão">
          <Input id="diasPrevistos" name="diasPrevistos" type="number" min={0} defaultValue={modelo?.diasPrevistos ?? 30} />
        </Field>
        <div className="md:col-span-3">
          <Field label="Descrição" htmlFor="descricao">
            <Textarea id="descricao" name="descricao" rows={2} defaultValue={modelo?.descricao ?? ""} />
          </Field>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={modelo?.ativo ?? true} /> Ativo</label>
        <label className="flex items-center gap-2 text-sm md:col-span-4"><input type="checkbox" name="visivelPortal" defaultChecked={modelo?.visivelPortal ?? true} /> Cliente acompanha os passos deste processo pelo portal</label>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Passos</h2>
        {e.passos && <p className="text-sm text-danger">{e.passos}</p>}
        <ol className="space-y-3">
          {passos.map((p, i) => (
            <li key={p.chave} className="space-y-2 rounded-md border border-border p-3">
              <div className="flex flex-wrap items-end gap-2">
                <span className="pb-2 text-sm font-semibold tabular-nums">{i + 1}.</span>
                <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">
                  Passo
                  <input name="p_titulo" value={p.titulo} onChange={(ev) => mudar(i, "titulo", ev.target.value)} required className={inputClasses} placeholder="Ex.: Consulta de viabilidade" />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Prazo (dias após o início)
                  <input name="p_dias" type="number" min={0} value={p.diasAposInicio} onChange={(ev) => mudar(i, "diasAposInicio", Number(ev.target.value))} className={`${inputClasses} w-28`} />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Responsável
                  <select name="p_resp" value={p.responsavelId ?? ""} onChange={(ev) => mudar(i, "responsavelId", Number(ev.target.value) || null)} className={`${inputClasses} w-48`}>
                    <option value="">O gestor do processo</option>
                    {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                  </select>
                </label>
                <div className="flex gap-1 pb-1">
                  <Button type="button" variante="ghost" tamanho="sm" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir passo"><ArrowUp className="size-3" aria-hidden /></Button>
                  <Button type="button" variante="ghost" tamanho="sm" onClick={() => mover(i, 1)} disabled={i === passos.length - 1} aria-label="Descer passo"><ArrowDown className="size-3" aria-hidden /></Button>
                  <Button type="button" variante="ghost" tamanho="sm" onClick={() => setPassos((ps) => ps.filter((_, j) => j !== i))} disabled={passos.length === 1} aria-label="Remover passo"><Trash2 className="size-3" aria-hidden /></Button>
                </div>
              </div>
              <input type="hidden" name="p_aut" value={p.pedeAutorizacao ? "1" : "0"} />
              <input type="hidden" name="p_email" value={p.emailCliente ? "1" : "0"} />
              <input type="hidden" name="p_texto" value={p.textoEmail} />
              <input type="hidden" name="p_desc" value={p.descricao} />
              <input type="hidden" name="p_opcoes" value={listaOpcoes(p.opcoes).join("\n")} />
              <input type="hidden" name="p_cond" value={p.condChave && ordemDe(p.condChave) > 0 && ordemDe(p.condChave) < i + 1 ? ordemDe(p.condChave) : ""} />
              <input type="hidden" name="p_condop" value={p.condChave ? p.condOpcao : ""} />
              <input type="hidden" name="p_sub" value={p.subModeloId ?? ""} />
              <div className="flex flex-wrap gap-4 pl-6 text-xs">
                <label className="flex items-center gap-1"><input type="checkbox" checked={p.pedeAutorizacao} onChange={(ev) => mudar(i, "pedeAutorizacao", ev.target.checked)} /> Gestor precisa autorizar</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={p.emailCliente} onChange={(ev) => mudar(i, "emailCliente", ev.target.checked)} /> Avisar o cliente por e-mail ao concluir</label>
                {modelos.filter((m) => m.id !== modelo?.id).length > 0 && (
                  <label className="flex items-center gap-1">
                    Incluir os passos do modelo
                    <select aria-label="Sub-modelo" value={p.subModeloId ?? ""} onChange={(ev) => mudar(i, "subModeloId", Number(ev.target.value) || null)} className={`${inputClasses} h-7 w-48 text-xs`}>
                      <option value="">— nenhum</option>
                      {modelos.filter((m) => m.id !== modelo?.id).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  </label>
                )}
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={p.opcoes !== ""} onChange={(ev) => mudar(i, "opcoes", ev.target.checked ? "Sim\nNão" : "")} /> Passo de decisão (abre caminhos)
                </label>
              </div>
              {p.opcoes !== "" && (
                <div className="ml-6 grid gap-1 rounded-md bg-surface-alt p-2 text-xs md:w-1/2">
                  <label htmlFor={`op-${p.chave}`} className="font-semibold">Respostas possíveis (uma por linha)</label>
                  <textarea id={`op-${p.chave}`} rows={3} value={p.opcoes} onChange={(ev) => mudar(i, "opcoes", ev.target.value)} className={`${inputClasses} h-auto py-2`} />
                  <span className="text-text-muted">Ao concluir, quem faz o passo escolhe uma resposta. Os passos ligados a outras respostas são pulados.</span>
                </div>
              )}
              {(() => {
                const decisoes = passos.slice(0, i).filter((x) => listaOpcoes(x.opcoes).length > 0);
                if (!decisoes.length) return null;
                const dec = passos.find((x) => x.chave === p.condChave);
                return (
                  <div className="ml-6 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold">Só acontece se</span>
                    <select
                      aria-label="Passo de decisão"
                      value={dec && decisoes.includes(dec) ? dec.chave : ""}
                      onChange={(ev) => {
                        const nova = passos.find((x) => x.chave === ev.target.value);
                        mudar(i, "condChave", nova ? nova.chave : null);
                        mudar(i, "condOpcao", nova ? listaOpcoes(nova.opcoes)[0] ?? "" : "");
                      }}
                      className={`${inputClasses} h-8 w-56`}
                    >
                      <option value="">sempre (não depende de decisão)</option>
                      {decisoes.map((x) => <option key={x.chave} value={x.chave}>{ordemDe(x.chave)}. {x.titulo || "(sem título)"}</option>)}
                    </select>
                    {dec && decisoes.includes(dec) && (
                      <>
                        <span>for respondido</span>
                        <select aria-label="Resposta" value={p.condOpcao} onChange={(ev) => mudar(i, "condOpcao", ev.target.value)} className={`${inputClasses} h-8 w-40`}>
                          {listaOpcoes(dec.opcoes).map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </>
                    )}
                  </div>
                );
              })()}
              <details className="pl-6 text-xs">
                <summary className="cursor-pointer text-text-muted">Instruções{p.emailCliente ? " e texto do e-mail" : ""}</summary>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <textarea value={p.descricao} onChange={(ev) => mudar(i, "descricao", ev.target.value)} rows={3} placeholder="Como fazer este passo" aria-label="Instruções do passo" className={`${inputClasses} h-auto py-2`} />
                  {p.emailCliente && (
                    <textarea
                      value={p.textoEmail}
                      onChange={(ev) => mudar(i, "textoEmail", ev.target.value)}
                      rows={3}
                      placeholder={'Vazio = texto padrão. Variáveis: {empresa} {processo} {passo}'}
                      aria-label="Texto do e-mail ao cliente"
                      className={`${inputClasses} h-auto py-2`}
                    />
                  )}
                </div>
              </details>
            </li>
          ))}
        </ol>
        <Button type="button" variante="secondary" onClick={() => setPassos((ps) => [...ps, novoPasso()])}><Plus className="size-4" aria-hidden /> Adicionar passo</Button>
      </section>

      <div className="flex items-center gap-3">
        <Button type="submit" variante="primary" carregando={salvando}>Salvar modelo</Button>
        {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
      </div>
    </form>
  );
}
