"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { CheckCircle2, FileText, PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmarClique } from "@/components/ui/confirmacao";
import { AcaoAlinhada, Field, Input } from "@/components/ui/field";
import type { ResultadoTeste } from "@/lib/whatsapp";
import { TIPOS_WHATSAPP, type DefTipoWa } from "@/lib/whatsapp-tipos";
import { salvarContaWhatsapp, salvarModeloWhatsapp, testarWhatsapp, type Estado } from "./actions";

export interface ModeloSalvo { tipo: string; template: string; idioma: string; ativo: boolean; formato: string; verificadoEm: string | null }
export interface ContaWa {
  tokenFinal: string | null; // null = sem credenciais salvas
  phoneNumberId: string;
  businessAccountId: string;
  apiVersao: string;
  testadoEm: string | null;
  numeroExibicao: string | null;
}

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <p role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</p>;
}

/** Exemplo de texto para cadastrar o modelo na Meta (o usuário copia e ajusta). */
function exemploCorpo(d: DefTipoWa) {
  if (d.tipo === "lembrete_vencimento")
    return "Olá! Lembrete do escritório: as guias da {{1}} vencem em breve: {{2}}. O primeiro vencimento é {{3}}. Se já pagou, desconsidere.";
  if (d.tipo === "guia_agendada")
    return "Olá! Segue a guia de {{2}} da {{1}}, competência {{3}}, com vencimento em {{4}}. Qualquer dúvida, é só responder.";
  return "Olá! Segue em anexo a guia de {{2}} da empresa {{1}}, competência {{3}}, com vencimento em {{4}}.";
}

function LinhaModelo({ def, salvo, sugestoes }: { def: DefTipoWa; salvo?: ModeloSalvo; sugestoes: string[] }) {
  const [estado, acao, pend] = useActionState(salvarModeloWhatsapp, null);
  const id = `wa_${def.tipo}`;
  return (
    <form action={acao} className="space-y-3 border-b border-border py-4 last:border-0">
      <input type="hidden" name="tipo" value={def.tipo} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold">{def.rotulo}</h4>
        <span className="text-xs text-text-muted">
          {salvo ? (salvo.verificadoEm ? `Conferido na Meta em ${new Date(salvo.verificadoEm).toLocaleDateString("pt-BR")}` : "Não conferido na Meta") : "Sem modelo: não vai pelo WhatsApp"}
        </span>
      </div>
      <p className="text-xs text-text-muted">{def.quando}</p>
      <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_8rem_auto_auto]">
        <Field label="Nome do modelo na Meta" htmlFor={`${id}_t`} erro={estado?.erros?.template}>
          <Input id={`${id}_t`} name="template" defaultValue={salvo?.template ?? ""} placeholder={`ex.: ${def.tipo}`} list={`${id}_lista`} autoComplete="off" spellCheck={false} />
        </Field>
        <datalist id={`${id}_lista`}>{sugestoes.map((n) => <option key={n} value={n} />)}</datalist>
        <Field label="Idioma" htmlFor={`${id}_i`} erro={estado?.erros?.idioma}>
          <Input id={`${id}_i`} name="idioma" defaultValue={salvo?.idioma ?? "pt_BR"} spellCheck={false} />
        </Field>
        <AcaoAlinhada>
          <label className="flex h-9.5 items-center gap-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={salvo?.ativo ?? false} /> Enviar automático</label>
        </AcaoAlinhada>
        <AcaoAlinhada>
          <Button type="submit" variante="secondary" carregando={pend}>Salvar</Button>
        </AcaoAlinhada>
      </div>
      <Msg e={estado} />
      <details className="rounded-md bg-surface-alt p-3 text-xs">
        <summary className="cursor-pointer font-semibold">Como criar este modelo na Meta</summary>
        <ul className="mt-2 space-y-1 text-text-muted">
          <li>Categoria: <strong className="text-text">Utilidade</strong> · Idioma: Português (BR) = <code>pt_BR</code></li>
          <li>Cabeçalho: {def.documento ? <strong className="text-text">Mídia › Documento</strong> : <strong className="text-text">nenhum (ou texto fixo)</strong>}{def.documento && " (a guia em PDF vai aqui)"}</li>
          <li>
            Variáveis do corpo, nesta ordem:{" "}
            {def.variaveis.map((v, i) => (
              <span key={v.nome} className="mr-2 inline-block"><code>{`{{${i + 1}}}`}</code> ou <code>{`{{${v.nome}}}`}</code> = {v.rotulo} <span className="opacity-70">(ex.: {v.exemplo})</span></span>
            ))}
          </li>
          <li className="pt-1">Exemplo de texto:<br /><span className="mt-1 block rounded border border-border bg-surface p-2 text-text">{exemploCorpo(def)}</span></li>
        </ul>
      </details>
    </form>
  );
}

export function WhatsappIntegracao({ conta, modelos }: { conta: ContaWa; modelos: ModeloSalvo[] }) {
  const [teste, setTeste] = useState<(ResultadoTeste & { erros?: Record<string, string> }) | null>(null);
  const [testando, iniciar] = useTransition();
  const [estado, salvar, salvando] = useActionState(salvarContaWhatsapp, null);
  const form = useRef<HTMLFormElement>(null);
  const aprovados = (teste?.modelos ?? []).filter((m) => m.status === "APPROVED").map((m) => m.nome);
  const salva = conta.tokenFinal !== null;
  const e = { ...(teste?.erros ?? {}), ...(estado?.erros ?? {}) };
  return (
    <div className="space-y-4">
      <form ref={form} action={salvar} className="space-y-4 rounded-md border border-border p-4" autoComplete="off">
        <input type="hidden" name="remover" value="0" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">Conta do WhatsApp Business (Meta)</h4>
          <span className={`text-xs ${salva ? (conta.testadoEm ? "text-success" : "text-warning") : "text-text-muted"}`}>
            {!salva ? "Não configurado" : conta.testadoEm ? `Conectado${conta.numeroExibicao ? `: ${conta.numeroExibicao}` : ""} · testado em ${new Date(conta.testadoEm).toLocaleString("pt-BR")}` : "Salvo, ainda sem teste com sucesso"}
          </span>
        </div>
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Field label="Token de acesso permanente" htmlFor="wa_token" erro={e.token} dica={salva ? `Salvo (termina em ${conta.tokenFinal}). Deixe em branco para manter.` : "Token de um usuário do sistema do Business Manager, com permissão whatsapp_business_messaging."}>
            <Input id="wa_token" name="token" type="password" autoComplete="new-password" spellCheck={false} placeholder={salva ? `•••••••••••• ${conta.tokenFinal}` : "EAAG..."} />
          </Field>
          <Field label="Id do número de telefone" htmlFor="wa_num" erro={e.phoneNumberId} dica="Phone number ID, no painel do WhatsApp da Meta (não é o telefone).">
            <Input id="wa_num" name="phoneNumberId" inputMode="numeric" defaultValue={conta.phoneNumberId} spellCheck={false} />
          </Field>
          <Field label="Id da conta WhatsApp Business (opcional)" htmlFor="wa_conta" erro={e.businessAccountId} dica="WhatsApp Business Account ID: permite listar e conferir os modelos aprovados.">
            <Input id="wa_conta" name="businessAccountId" inputMode="numeric" defaultValue={conta.businessAccountId} spellCheck={false} />
          </Field>
          <Field label="Versão da API" htmlFor="wa_ver" erro={e.apiVersao}>
            <Input id="wa_ver" name="apiVersao" defaultValue={conta.apiVersao || "v21.0"} spellCheck={false} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
          <Button type="button" variante="secondary" carregando={testando} onClick={() => form.current && iniciar(async () => setTeste(await testarWhatsapp(new FormData(form.current!))))}>
            <PlugZap className="size-4" aria-hidden /> Testar conexão
          </Button>
          {salva && (
            <Button
              type="submit"
              variante="ghost"
              formNoValidate
              onClick={(ev) => {
                const f = ev.currentTarget.form!;
                confirmarClique(
                  ev,
                  { titulo: "Remover credenciais", mensagem: "Remover as credenciais do WhatsApp? Nenhuma guia irá mais pelo WhatsApp.", confirmar: "Remover", perigo: true },
                  () => { (f.elements.namedItem("remover") as HTMLInputElement).value = "1"; },
                );
              }}
            >
              Remover
            </Button>
          )}
          <Msg e={estado} />
        </div>
        <p className="text-xs text-text-muted">O token fica cifrado no banco e nunca volta para a tela. &quot;Testar conexão&quot; consulta o número na Meta, sem enviar mensagem.</p>
        {teste && !teste.ok && <p role="alert" className="text-sm text-danger">Falhou: {teste.erro}</p>}
        {teste?.ok && teste.numero && (
          <div role="status" className="space-y-1 rounded-md bg-surface-alt p-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-success"><CheckCircle2 className="size-4" aria-hidden /> Conectado</p>
            <p>Número: <strong>{teste.numero.exibicao}</strong> · {teste.numero.nome}</p>
            <p className="text-xs text-text-muted">Qualidade: {teste.numero.qualidade ?? "?"}{teste.numero.statusNome ? ` · nome ${teste.numero.statusNome.toLowerCase()}` : ""}</p>
            {teste.conta && teste.modelos && (
              <p className="text-xs text-text-muted">
                {aprovados.length} modelo(s) aprovado(s){teste.modelos.length > aprovados.length ? `, ${teste.modelos.length - aprovados.length} em análise/recusado(s)` : ""}. Os aprovados aparecem como sugestão nos campos abaixo.
              </p>
            )}
            {teste.erroModelos && <p className="text-xs text-warning">Não listei os modelos: {teste.erroModelos}</p>}
          </div>
        )}
      </form>

      <div>
        <h4 className="flex items-center gap-2 text-sm font-semibold"><FileText className="size-4" aria-hidden /> Modelo de cada tipo de envio</h4>
        <p className="text-xs text-text-muted">
          A Meta só aceita mensagem com modelo aprovado. A guia vai pelo WhatsApp para os contatos marcados com &quot;Receber pelo WhatsApp&quot;.
          &quot;Enviar automático&quot; manda junto com o e-mail; sem ele, só pelo botão da demanda (envio da guia).
        </p>
        {TIPOS_WHATSAPP.map((d) => (
          <LinhaModelo key={d.tipo} def={d} salvo={modelos.find((m) => m.tipo === d.tipo)} sugestoes={aprovados} />
        ))}
      </div>
    </div>
  );
}
