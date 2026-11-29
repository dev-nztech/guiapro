"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { AcaoAlinhada, Field, Input, Select, Textarea } from "@/components/ui/field";
import { aplicarResponsavelPadrao, enviarLogo, forcarEnvio, salvarConfiguracoes, salvarRegrasGerais,
  salvarIntegracoes, salvarDepartamento, salvarModeloEmail, salvarRegime, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <p role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</p>;
}

export interface Depto {
  id?: number;
  nome: string;
  responsavelPadraoId: number | null;
  horarioEnvioAgendado: string;
  frequenciaEnvio?: string;
  gestores?: number[];
  paiId?: number | null;
}

function AcaoDepto({ id, acao, rotulo }: { id: number; acao: typeof forcarEnvio; rotulo: string }) {
  const [estado, fazer, pend] = useActionState(acao, null);
  return (
    <form action={fazer} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>{rotulo}</Button>
      <Msg e={estado} />
    </form>
  );
}

export function DepartamentoLinha({ depto, usuarios, pais = [] }: { depto: Depto; usuarios: { id: number; nome: string }[]; pais?: { id: number; nome: string }[] }) {
  const [estado, acao, salvando] = useActionState(salvarDepartamento, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && !depto.id) ref.current?.reset();
  }, [estado, depto.id]);
  const pre = depto.id ? `d${depto.id}` : "novo";
  const e = estado?.erros ?? {};
  return (
    <form ref={ref} action={acao} className="grid items-start gap-x-3 gap-y-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_8.5rem_minmax(0,1.3fr)_auto]">
      {depto.id && <input type="hidden" name="id" value={depto.id} />}
      <Field label="Departamento" htmlFor={`${pre}_nome`} erro={e.nome}>
        <Input id={`${pre}_nome`} name="nome" defaultValue={depto.nome} required placeholder={depto.id ? undefined : "Novo departamento"} />
      </Field>
      <Field label="Subdepartamento de" htmlFor={`${pre}_pai`}>
        <Select id={`${pre}_pai`} name="paiId" defaultValue={depto.paiId ?? ""}>
          <option value="">— (principal)</option>
          {pais.filter((p) => p.id !== depto.id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </Select>
      </Field>
      <Field label="Responsável padrão" htmlFor={`${pre}_resp`} dica="Quando a empresa não tem responsável no departamento">
        <Select id={`${pre}_resp`} name="responsavelPadraoId" defaultValue={depto.responsavelPadraoId ?? ""}>
          <option value="">—</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
      </Field>
      <Field label="Horário do envio" htmlFor={`${pre}_hora`} erro={e.horarioEnvioAgendado}>
        <Input id={`${pre}_hora`} name="horarioEnvioAgendado" type="time" defaultValue={depto.horarioEnvioAgendado.slice(0, 5)} required />
      </Field>
      <Field label="Envio agendado" htmlFor={`${pre}_freq`}>
        <Select id={`${pre}_freq`} name="frequenciaEnvio" defaultValue={depto.frequenciaEnvio ?? "horario"}>
          <option value="horario">Uma vez, no horário</option>
          <option value="hora_em_hora">De hora em hora</option>
        </Select>
      </Field>
      <AcaoAlinhada className="order-last md:col-span-2 xl:order-none xl:col-span-1">
        <Button type="submit" variante={depto.id ? "secondary" : "primary"} carregando={salvando} className="w-full xl:w-auto">{depto.id ? "Salvar" : "Incluir"}</Button>
        <Msg e={estado} />
      </AcaoAlinhada>
      <fieldset className="md:col-span-2 xl:col-span-6">
        <legend className="mb-1.5 text-xs font-semibold">Gestores <span className="font-normal text-text-muted">(veem todas as demandas, processos e solicitações do departamento)</span></legend>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {usuarios.map((u) => (
            <label key={u.id} className="flex items-center gap-2">
              <input type="checkbox" name="gestores" value={u.id} defaultChecked={depto.gestores?.includes(u.id)} /> {u.nome}
            </label>
          ))}
        </div>
      </fieldset>
    </form>
  );
}

export function AcoesDepartamento({ id }: { id: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AcaoDepto id={id} acao={forcarEnvio} rotulo="Forçar envio dos agendados agora" />
      <AcaoDepto id={id} acao={aplicarResponsavelPadrao} rotulo="Aplicar responsável padrão às empresas" />
    </div>
  );
}

export function RegimeLinha({ regime }: { regime: { id?: number; nome: string; ativo: boolean; obrigacoes?: number } }) {
  const [estado, acao, salvando] = useActionState(salvarRegime, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && !regime.id) ref.current?.reset();
  }, [estado, regime.id]);
  const pre = regime.id ? `r${regime.id}` : "rnovo";
  return (
    <form ref={ref} action={acao} className="grid items-start gap-3 border-b border-border py-3 last:border-0 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
      {regime.id && <input type="hidden" name="id" value={regime.id} />}
      <Field label="Regime tributário" htmlFor={`${pre}_nome`} erro={estado?.erros?.nome}>
        <Input id={`${pre}_nome`} name="nome" defaultValue={regime.nome} required placeholder={regime.id ? undefined : "Novo regime"} />
      </Field>
      <AcaoAlinhada>
        <p className="flex h-9.5 items-center text-sm text-text-muted">{regime.id ? `${regime.obrigacoes ?? 0} obrigação(ões) padrão` : ""}</p>
      </AcaoAlinhada>
      <AcaoAlinhada>
        <label className="flex h-9.5 items-center gap-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={regime.ativo} /> Ativo</label>
      </AcaoAlinhada>
      <AcaoAlinhada>
        <Button type="submit" variante={regime.id ? "secondary" : "primary"} carregando={salvando}>{regime.id ? "Salvar" : "Incluir"}</Button>
        <Msg e={estado} />
      </AcaoAlinhada>
    </form>
  );
}

export function ConfiguracoesForm({
  protocoloVazio,
  janelaGeracaoMeses,
  responsavelAoOk,
  envioPadrao,
  remetenteNome,
  remetenteEmail,
}: {
  protocoloVazio: string;
  janelaGeracaoMeses: number;
  responsavelAoOk: string;
  envioPadrao: string;
  remetenteNome: string;
  remetenteEmail: string;
}) {
  const [estado, acao, salvando] = useActionState(salvarConfiguracoes, null);
  return (
    <form action={acao} className="grid items-start gap-4 md:grid-cols-2">
      <Field label="Baixa sem protocolo" htmlFor="protocoloVazio" dica="O que acontece quando o protocolo fica em branco">
        <Select id="protocoloVazio" name="protocoloVazio" defaultValue={protocoloVazio}>
          <option value="considerar_entregue">Considerar entregue (grava "OK")</option>
          <option value="exigir_protocolo">Só anexar o arquivo; continua pendente</option>
        </Select>
      </Field>
      <Field label="Gerar demandas para" htmlFor="janelaGeracaoMeses" dica="Meses à frente, contando o atual">
        <Select id="janelaGeracaoMeses" name="janelaGeracaoMeses" defaultValue={janelaGeracaoMeses}>
          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} {n === 1 ? "mês" : "meses"}</option>)}
        </Select>
      </Field>
      <Field label="Responsável ao dar baixa" htmlFor="responsavelAoOk" dica="Quem fica como responsável da demanda depois da baixa">
        <Select id="responsavelAoOk" name="responsavelAoOk" defaultValue={responsavelAoOk}>
          <option value="manter">Manter o responsável da demanda</option>
          <option value="quem_baixou">Passar para quem deu a baixa</option>
        </Select>
      </Field>
      <Field label="Opção padrão de envio por e-mail" htmlFor="envioPadrao" dica="Já vem marcada ao dar baixa (se a empresa tiver contato)">
        <Select id="envioPadrao" name="envioPadrao" defaultValue={envioPadrao}>
          <option value="nao">Não enviar</option>
          <option value="imediato">Enviar agora</option>
          <option value="agendado">Agendar para o horário do departamento</option>
          <option value="pre_agendado">Junto com o próximo envio</option>
        </Select>
      </Field>
      <Field label="Nome do remetente nos e-mails" htmlFor="remetenteNome" dica="Ex.: Escritório Contábil Silva">
        <Input id="remetenteNome" name="remetenteNome" defaultValue={remetenteNome} maxLength={120} />
      </Field>
      <Field label="E-mail para respostas dos clientes" htmlFor="remetenteEmail" erro={estado?.erros?.remetenteEmail} dica="Vai como 'Responder para'; o envio continua pela conta SMTP do .env.local">
        <Input id="remetenteEmail" name="remetenteEmail" type="email" defaultValue={remetenteEmail} />
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4 md:col-span-2">
        <Msg e={estado} />
        <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
      </div>
    </form>
  );
}

export function ModeloEmailForm({ tipo, titulo, assunto, corpo, variaveis, personalizado }: { tipo: string; titulo: string; assunto: string; corpo: string; variaveis: string[]; personalizado: boolean }) {
  const [estado, acao, salvando] = useActionState(salvarModeloEmail, null);
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="space-y-3 border-b border-border py-4 last:border-0">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="restaurar" defaultValue="" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <span className="text-xs text-text-muted">{personalizado ? "Personalizado" : "Texto padrão do sistema"}</span>
      </div>
      <Field label="Assunto" htmlFor={`m_${tipo}_assunto`} erro={e.assunto}>
        <Input id={`m_${tipo}_assunto`} name="assunto" defaultValue={assunto} required />
      </Field>
      <Field label="Texto" htmlFor={`m_${tipo}_corpo`} erro={e.corpo} dica={`Variáveis: ${variaveis.map((v) => `{${v}}`).join(" ")}. Linha só com variáveis vazias some do e-mail.`}>
        <Textarea id={`m_${tipo}_corpo`} name="corpo" rows={8} defaultValue={corpo} required />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variante="primary" carregando={salvando} onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("restaurar")) as HTMLInputElement).value = ""; }}>Salvar modelo</Button>
        {personalizado && (
          <Button type="submit" variante="ghost" formNoValidate onClick={(e) => { ((e.currentTarget.form!.elements.namedItem("restaurar")) as HTMLInputElement).value = "1"; }}>
            Restaurar padrão
          </Button>
        )}
        <Msg e={estado} />
      </div>
    </form>
  );
}

export function IntegracoesForm({ certAvisoDias }: { certAvisoDias: string }) {
  const [estado, acao, salvando] = useActionState(salvarIntegracoes, null);
  return (
    <form action={acao} className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
      <Field label="Avisar vencimento de certificados com" htmlFor="certAvisoDias" dica="Dias antes do vencimento, separados por vírgula. Também avisa no dia seguinte ao vencimento.">
        <Input id="certAvisoDias" name="certAvisoDias" defaultValue={certAvisoDias} />
      </Field>
      <AcaoAlinhada>
        <Button type="submit" variante="secondary" carregando={salvando}>Salvar</Button>
        <Msg e={estado} />
      </AcaoAlinhada>
    </form>
  );
}

export function RegrasGeraisForm({ v }: { v: { lembreteVencDias: number; envelopeRegra: string; expedienteInicio: string; expedienteFim: string; expedienteMinutos: number; npsAtivo: boolean } }) {
  const [estado, acao, pend] = useActionState(salvarRegrasGerais, null);
  return (
    <form action={acao} className="grid items-start gap-4 md:grid-cols-3">
      <Field label="Lembrar o cliente do vencimento" htmlFor="lembreteVencDias" dica="Dias antes do vencimento das guias já enviadas (0 = não lembrar)">
        <Input id="lembreteVencDias" name="lembreteVencDias" type="number" min={0} max={30} defaultValue={v.lembreteVencDias} />
      </Field>
      <Field label="Envelope 'lido' quando o cliente abrir" htmlFor="envelopeRegra" dica="Para demandas com mais de uma guia enviada">
        <Select id="envelopeRegra" name="envelopeRegra" defaultValue={v.envelopeRegra}>
          <option value="algum">pelo menos um dos arquivos</option>
          <option value="todos">todos os arquivos</option>
        </Select>
      </Field>
      <Field label="Minutos produtivos por dia" htmlFor="expedienteMinutos" dica="Padrão dos novos colaboradores (APLA e planejamento)">
        <Input id="expedienteMinutos" name="expedienteMinutos" type="number" min={60} max={900} defaultValue={v.expedienteMinutos} />
      </Field>
      <Field label="Expediente: início" htmlFor="expedienteInicio"><Input id="expedienteInicio" name="expedienteInicio" type="time" defaultValue={v.expedienteInicio.slice(0, 5)} /></Field>
      <Field label="Expediente: fim" htmlFor="expedienteFim"><Input id="expedienteFim" name="expedienteFim" type="time" defaultValue={v.expedienteFim.slice(0, 5)} /></Field>
      <AcaoAlinhada>
        <label className="flex h-9.5 items-center gap-2 text-sm"><input type="checkbox" name="aplicarMinutos" /> Aplicar também aos colaboradores atuais</label>
      </AcaoAlinhada>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 md:col-span-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="npsAtivo" defaultChecked={v.npsAtivo} /> Pesquisa de satisfação (NPS) no portal, a cada 90 dias</label>
        <div className="flex items-center gap-3">
          <Msg e={estado} />
          <Button type="submit" variante="primary" carregando={pend}>Salvar</Button>
        </div>
      </div>
    </form>
  );
}

export function LogoForm({ temLogo, escritorioId }: { temLogo: boolean; escritorioId: number }) {
  const [estado, acao, pend] = useActionState(enviarLogo, null);
  return (
    <form action={acao} className="grid items-start gap-4 md:grid-cols-[auto_minmax(0,1fr)_auto]">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold">Logo atual</span>
        <div className="flex h-9.5 w-40 items-center justify-center rounded-md border border-dashed border-border-input bg-surface-alt px-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {temLogo ? <img src={`/api/logo/${escritorioId}?v=${Date.now()}`} alt="Logo atual do escritório" className="max-h-8 max-w-full object-contain" /> : <span className="text-xs text-text-muted">Sem logo</span>}
        </div>
      </div>
      <Field label="Novo logo (PNG ou JPG, até 1 MB)" htmlFor="logo" dica="Aparece no portal do cliente e no topo dos e-mails">
        <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg" className="pl-0" />
      </Field>
      <input type="hidden" name="remover" value="0" />
      <AcaoAlinhada>
        <div className="flex items-center gap-2">
          <Button type="submit" variante="secondary" carregando={pend}>Enviar</Button>
          {temLogo && <Button type="submit" variante="ghost" onClick={(e) => { const f = (e.currentTarget as HTMLButtonElement).form; if (f) (f.elements.namedItem("remover") as HTMLInputElement).value = "1"; }}>Remover</Button>}
        </div>
        <Msg e={estado} />
      </AcaoAlinhada>
    </form>
  );
}
