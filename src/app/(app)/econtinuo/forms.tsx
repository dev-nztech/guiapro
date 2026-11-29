"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, inputClasses } from "@/components/ui/field";
import { salvarConfigTemplate, salvarTemplate, testarDocumento, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-sm ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

export interface ConfigInicial {
  copiaLocal: boolean;
  enviaEmail: boolean;
  mininome: string;
  caminhoLocal: string;
  aoReenviar: string;
  semDemanda: string;
  anteciparVencimento: boolean;
  mensagemAntecipado: string;
  obrigacoes: number[];
}

export function ConfigTemplateForm({ templateId, mininomePadrao, inicial, obrigacoes }: { templateId: number; mininomePadrao: string; inicial: ConfigInicial; obrigacoes: { id: number; nome: string }[] }) {
  const [estado, acao, pend] = useActionState(salvarConfigTemplate, null);
  const [sel, setSel] = useState<number[]>(inicial.obrigacoes);
  const nome = (id: number) => obrigacoes.find((o) => o.id === id)?.nome ?? `#${id}`;
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="templateId" value={templateId} />
      {sel.map((id) => <input key={id} type="hidden" name="obrigacoes" value={id} />)}
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Faz cópia local?" htmlFor="copiaLocal"><Select id="copiaLocal" name="copiaLocal" defaultValue={inicial.copiaLocal ? "sim" : "nao"}><option value="sim">Sim</option><option value="nao">Não</option></Select></Field>
        <Field label="Envia e-mail ao cliente?" htmlFor="enviaEmail" dica="Usa o envio padrão das Configurações; se ele for 'não enviar', envia na hora."><Select id="enviaEmail" name="enviaEmail" defaultValue={inicial.enviaEmail ? "sim" : "nao"}><option value="nao">Não</option><option value="sim">Sim</option></Select></Field>
        <Field label="Mini-nome local" htmlFor="mininome"><Input id="mininome" name="mininome" defaultValue={inicial.mininome} placeholder={`Em branco = ${mininomePadrao}`} /></Field>
      </div>
      <Field label="Caminho local (pastas para salvar)" htmlFor="caminhoLocal" dica="Variáveis: [Empresa] [CNPJ] [DocDpto] [DocTipo] [DocCompAno] [DocCompMes] [DocNome]. Relativo à pasta de cópias do agente.">
        <Input id="caminhoLocal" name="caminhoLocal" defaultValue={inicial.caminhoLocal} placeholder="Em branco = [Empresa]/[DocDpto]/[DocTipo]/[DocCompAno]/[DocCompMes]/[DocNome]" />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Procedimento ao reenviar (demanda já entregue)" htmlFor="aoReenviar">
          <Select id="aoReenviar" name="aoReenviar" defaultValue={inicial.aoReenviar}>
            <option value="ignora">Ignora</option>
            <option value="reprocessa_mantem">Reprocessa e mantém arquivos anteriores</option>
            <option value="reprocessa_substitui">Reprocessa e substitui arquivos anteriores</option>
          </Select>
        </Field>
        <Field label="Caso não tenha demanda na competência" htmlFor="semDemanda">
          <Select id="semDemanda" name="semDemanda" defaultValue={inicial.semDemanda}><option value="ignora">Ignora (fica no Leitor de guias)</option><option value="cria">Criar entrega/demanda</option></Select>
        </Field>
        <Field label="Antecipar vencimento em dias não úteis?" htmlFor="antecipar"><Select id="antecipar" name="antecipar" defaultValue={inicial.anteciparVencimento ? "sim" : "nao"}><option value="nao">Não</option><option value="sim">Sim</option></Select></Field>
        <Field label="Mensagem de pagamento antecipado no e-mail" htmlFor="mensagemAntecipado"><Input id="mensagemAntecipado" name="mensagemAntecipado" defaultValue={inicial.mensagemAntecipado} placeholder="Em branco = 'Atenção! Pagamento precisa ser antecipado!'" /></Field>
      </div>
      <div className="space-y-2">
        <label htmlFor="addObrig" className="text-xs font-semibold">Obrigações correspondentes</label>
        <div className="flex min-h-10 flex-wrap gap-1 rounded-md border border-border-input p-2">
          {sel.length === 0 && <span className="text-sm text-danger">Indefinida/Sem uso</span>}
          {sel.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-pill bg-surface-alt px-2 py-0.5 text-xs">
              {nome(id)}
              <button type="button" aria-label={`Remover ${nome(id)}`} onClick={() => setSel(sel.filter((x) => x !== id))} className="text-text-muted hover:text-danger">×</button>
            </span>
          ))}
        </div>
        <select id="addObrig" value="" onChange={(e) => { const v = Number(e.target.value); if (v && !sel.includes(v)) setSel([...sel, v]); }} className={inputClasses}>
          <option value="">+ Adicionar obrigação…</option>
          {obrigacoes.filter((o) => !sel.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" carregando={pend}>Salvar</Button><Msg e={estado} /></div>
    </form>
  );
}

export function TemplateForm({ t }: { t?: { id: number; descricao: string; mininome: string; categoria: string; prioridade: number; ativo: boolean; regras: { todas: string[]; alguma: string[]; nenhuma: string[] } } }) {
  const [estado, acao, pend] = useActionState(salvarTemplate, null);
  return (
    <form action={acao} className="space-y-4">
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr_auto]">
        <Field label="Descrição" htmlFor="descricao"><Input id="descricao" name="descricao" required defaultValue={t?.descricao} placeholder="Ex.: Relatório de horas (sistema X)" /></Field>
        <Field label="Mini-nome" htmlFor="tmininome"><Input id="tmininome" name="mininome" defaultValue={t?.mininome} /></Field>
        <Field label="Categoria" htmlFor="categoria"><Input id="categoria" name="categoria" defaultValue={t?.categoria ?? "OUTROS"} list="categorias" /></Field>
        <Field label="Prioridade" htmlFor="prioridade" dica="Maior vence"><Input id="prioridade" name="prioridade" type="number" min={0} max={100} defaultValue={t?.prioridade ?? 40} /></Field>
      </div>
      <datalist id="categorias"><option value="GUIA" /><option value="FOLHA" /><option value="CONTABIL" /><option value="FISCAL" /><option value="CERTIDAO" /><option value="OUTROS" /></datalist>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Contém TODOS estes termos" htmlFor="todas" dica="Um por linha. Maiúsculas e acentos não importam."><Textarea id="todas" name="todas" rows={4} defaultValue={t?.regras.todas.join("\n")} /></Field>
        <Field label="Contém PELO MENOS UM destes" htmlFor="alguma"><Textarea id="alguma" name="alguma" rows={4} defaultValue={t?.regras.alguma.join("\n")} /></Field>
        <Field label="NÃO contém nenhum destes" htmlFor="nenhuma"><Textarea id="nenhuma" name="nenhuma" rows={4} defaultValue={t?.regras.nenhuma.join("\n")} /></Field>
      </div>
      {t && <Field label="Situação" htmlFor="ativo"><Select id="ativo" name="ativo" defaultValue={t.ativo ? "sim" : "nao"}><option value="sim">Ativo</option><option value="nao">Inativo</option></Select></Field>}
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" carregando={pend}>{t ? "Salvar template" : "Criar template"}</Button><Msg e={estado} /></div>
    </form>
  );
}

export function TestarDocumento() {
  const [estado, acao, pend] = useActionState(testarDocumento, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-3">
      <label htmlFor="arqTeste" className="text-sm font-semibold">Testar um PDF</label>
      <input id="arqTeste" name="arquivo" type="file" accept="application/pdf" required className="text-sm" />
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Reconhecer</Button>
      <Msg e={estado} />
    </form>
  );
}
