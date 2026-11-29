"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Copy, Download, Eye, EyeOff, FileKey2, FileUp, Send } from "lucide-react";
import { Button, botaoClasses } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { acaoCertificado, enviarAvisosCertificados, enviarRelatorioCertAgora, lerArquivoCertificado, salvarCertificado, salvarRelatorioCert, verSenhaCertificado, type Estado } from "./actions";

type Opcao = { id: number; nome: string };
export type Cert = {
  id?: number;
  titular: string;
  documento: string | null;
  tipo: string;
  emissora: string | null;
  numeroSerie: string | null;
  validoDe: string | null;
  validoAte: string;
  empresaId: number | null;
  responsavelId: number | null;
  avisarCliente: boolean;
  observacoes: string | null;
};
const TIPOS = ["e-CNPJ A1", "e-CNPJ A3", "e-CPF A1", "e-CPF A3", "NF-e", "Outro"];

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-xs ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

const FORM_NOVO = "form-cert-novo";

/** Arquivo + senha. No cadastro novo ficam fora do formulário (atributo form) para "Ler certificado" não apagar a escolha. */
function CamposArquivo({ form, sufixo, refArquivo, refSenha }: { form?: string; sufixo: string; refArquivo?: React.Ref<HTMLInputElement>; refSenha?: React.Ref<HTMLInputElement> }) {
  return (
    <>
      <Field label="Arquivo do certificado" htmlFor={`arq-${sufixo}`}>
        <Input ref={refArquivo} id={`arq-${sufixo}`} name="arquivo" type="file" accept=".pfx,.p12,.cer,.crt,.pem,.der" form={form} className="h-auto py-1.5" />
      </Field>
      <Field label="Senha do .pfx" htmlFor={`senha-${sufixo}`}>
        <Input ref={refSenha} id={`senha-${sufixo}`} name="senhaPfx" type="password" autoComplete="new-password" form={form} placeholder="Senha do certificado" />
      </Field>
    </>
  );
}

function GuardarSenha({ form }: { form?: string }) {
  return (
    <label className="flex items-center gap-2.5 text-sm">
      <input type="checkbox" name="guardarSenha" form={form} />
      Guardar a senha <span className="text-text-muted">(cifrada; só administradores veem)</span>
    </label>
  );
}

export function CertificadoForm({
  c,
  empresas,
  usuarios,
  aoSalvar,
  idForm,
  cofre,
}: {
  c?: Partial<Cert>;
  empresas: Opcao[];
  usuarios: Opcao[];
  aoSalvar?: () => void;
  idForm?: string;
  cofre?: { pode: boolean; temArquivo: boolean; temSenha: boolean; arquivoNome: string | null; arquivoTipo: string | null };
}) {
  const [estado, acao, pend] = useActionState(salvarCertificado, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && !c?.id) { ref.current?.reset(); aoSalvar?.(); }
  }, [estado, c?.id, aoSalvar]);
  const e = estado?.erros ?? {};
  const erroArquivo = e.arquivo ?? e.senhaPfx;
  const sufixo = String(c?.id ?? "novo");
  return (
    <form ref={ref} id={idForm} action={acao} className="space-y-5">
      {c?.id && <input type="hidden" name="id" value={c.id} />}
      <div className="grid items-start gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2"><Field label="Titular" htmlFor={`tit-${sufixo}`} erro={e.titular}><Input id={`tit-${sufixo}`} name="titular" defaultValue={c?.titular ?? ""} required /></Field></div>
        <Field label="CNPJ / CPF" htmlFor={`doc-${sufixo}`} erro={e.documento}><Input id={`doc-${sufixo}`} name="documento" defaultValue={c?.documento ?? ""} inputMode="numeric" /></Field>
        <Field label="Tipo" htmlFor={`tipo-${sufixo}`}>
          <Select id={`tipo-${sufixo}`} name="tipo" defaultValue={c?.tipo ?? "e-CNPJ A1"}>{TIPOS.map((x) => <option key={x}>{x}</option>)}</Select>
        </Field>

        <div className="sm:col-span-2">
          <Field label="Empresa" htmlFor={`emp-${sufixo}`} dica="Vazio = certificado do escritório ou de pessoa física">
            <Select id={`emp-${sufixo}`} name="empresaId" defaultValue={c?.empresaId ?? ""}>
              <option value="">—</option>
              {empresas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Válido de" htmlFor={`de-${sufixo}`}><Input id={`de-${sufixo}`} name="validoDe" type="date" defaultValue={c?.validoDe ?? ""} /></Field>
        <Field label="Válido até" htmlFor={`ate-${sufixo}`} erro={e.validoAte}><Input id={`ate-${sufixo}`} name="validoAte" type="date" defaultValue={c?.validoAte ?? ""} required /></Field>

        <div className="sm:col-span-2"><Field label="Emissora (AC)" htmlFor={`ac-${sufixo}`}><Input id={`ac-${sufixo}`} name="emissora" defaultValue={c?.emissora ?? ""} /></Field></div>
        <Field label="Número de série" htmlFor={`ns-${sufixo}`}><Input id={`ns-${sufixo}`} name="numeroSerie" defaultValue={c?.numeroSerie ?? ""} /></Field>
        <Field label="Responsável no escritório" htmlFor={`resp-${sufixo}`} dica="Recebe os avisos por e-mail">
          <Select id={`resp-${sufixo}`} name="responsavelId" defaultValue={c?.responsavelId ?? ""}>
            <option value="">—</option>
            {usuarios.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </Select>
        </Field>

        <div className="sm:col-span-2 lg:col-span-4">
          <Field label="Observações" htmlFor={`obs-${sufixo}`}><Textarea id={`obs-${sufixo}`} name="observacoes" rows={2} defaultValue={c?.observacoes ?? ""} /></Field>
        </div>
      </div>

      {c?.id && cofre && (
        <div className="space-y-3 rounded-lg bg-surface-alt p-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <FileKey2 className="size-4 text-text-muted" aria-hidden />
            {cofre.temArquivo ? (
              <>
                <span className="font-medium">{cofre.arquivoNome ?? "certificado"}</span>
                <span className="text-xs text-text-muted">guardado com criptografia{cofre.temSenha ? " · senha guardada" : ""}</span>
                {cofre.pode && <a href={`/api/certificados/${c.id}/arquivo`} className={botaoClasses("secondary", "sm")}><Download aria-hidden /> Baixar</a>}
                {cofre.pode && cofre.temSenha && <VerSenha id={c.id} />}
              </>
            ) : (
              <span className="text-text-muted">Nenhum arquivo guardado. Envie o .pfx (com a senha) para guardar e poder baixar depois.</span>
            )}
          </div>
          <div className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-2">
            <CamposArquivo sufixo={sufixo} />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <GuardarSenha />
            {cofre.temArquivo && <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="removerArquivo" /> Remover o arquivo guardado</label>}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="avisarCliente" defaultChecked={c?.avisarCliente ?? true} /> Avisar também os contatos da empresa</label>
        <div className="flex flex-wrap items-center gap-3">
          {erroArquivo && <span role="alert" className="text-xs text-danger">{erroArquivo}</span>}
          <Msg e={estado} />
          <Button type="submit" carregando={pend}>{c?.id ? "Salvar" : "Cadastrar"}</Button>
        </div>
      </div>
    </form>
  );
}

/** Cadastro novo: escolher o .pfx + senha e "Ler certificado" preenche tudo; ao cadastrar, o arquivo é guardado cifrado. */
export function NovoCertificado({ empresas, usuarios }: { empresas: Opcao[]; usuarios: Opcao[] }) {
  const [lido, setLido] = useState<Estado>(null);
  const [lendo, iniciar] = useTransition();
  const [versao, setVersao] = useState(0);
  const arquivo = useRef<HTMLInputElement>(null);
  const senha = useRef<HTMLInputElement>(null);
  const pre: Partial<Cert> | undefined = lido?.lido ? { ...lido.lido, observacoes: null, avisarCliente: true, responsavelId: null } : undefined;

  function ler() {
    const f = arquivo.current?.files?.[0];
    if (!f) { setLido({ msg: "Escolha o arquivo do certificado." }); return; }
    const fd = new FormData();
    fd.append("arquivo", f);
    fd.append("senhaPfx", senha.current?.value ?? "");
    iniciar(async () => {
      const r = await lerArquivoCertificado(null, fd);
      setLido(r);
      if (r?.lido) setVersao((v) => v + 1);
    });
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-lg border border-dashed border-border-input/70 bg-surface-alt p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><FileKey2 className="size-[18px]" aria-hidden /></span>
          <div>
            <p className="text-sm font-semibold">Ler do arquivo do certificado</p>
            <p className="text-xs text-text-muted">Escolha o .pfx/.p12 e informe a senha: os dados são preenchidos sozinhos e o arquivo fica guardado com criptografia para baixar depois. Também aceita o arquivo público (.cer, .crt, .pem), sem senha.</p>
          </div>
        </div>
        <div className="grid items-end gap-x-4 gap-y-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
          <CamposArquivo form={FORM_NOVO} sufixo="novo" refArquivo={arquivo} refSenha={senha} />
          <Button type="button" variante="secondary" carregando={lendo} onClick={ler}><FileUp aria-hidden /> Ler certificado</Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <GuardarSenha form={FORM_NOVO} />
          <Msg e={lido} />
        </div>
      </section>
      <CertificadoForm
        key={versao}
        idForm={FORM_NOVO}
        c={pre}
        empresas={empresas}
        usuarios={usuarios}
        aoSalvar={() => {
          if (arquivo.current) arquivo.current.value = "";
          if (senha.current) senha.current.value = "";
          setLido({ ok: true, msg: "Certificado cadastrado. Ele já aparece na lista abaixo." });
          setVersao((v) => v + 1);
        }}
      />
    </div>
  );
}

/** Mostra a senha guardada por 30 segundos (administradores; o acesso fica registrado). */
export function VerSenha({ id }: { id: number }) {
  const [senha, setSenha] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pend, iniciar] = useTransition();
  useEffect(() => {
    if (!senha) return;
    const t = setTimeout(() => setSenha(null), 30_000);
    return () => clearTimeout(t);
  }, [senha]);
  if (senha)
    return (
      <span className="inline-flex items-center gap-2">
        <code className="rounded-md bg-surface px-2 py-1 font-mono text-xs shadow-sm">{senha}</code>
        <button type="button" className={botaoClasses("ghost", "sm")} onClick={() => navigator.clipboard?.writeText(senha)}><Copy aria-hidden /> Copiar</button>
        <button type="button" className={botaoClasses("ghost", "sm")} onClick={() => setSenha(null)}><EyeOff aria-hidden /> Ocultar</button>
      </span>
    );
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" variante="secondary" tamanho="sm" carregando={pend} onClick={() => iniciar(async () => { const r = await verSenhaCertificado(id); if (r.senha) { setSenha(r.senha); setErro(null); } else setErro(r.erro ?? "Erro."); })}>
        <Eye aria-hidden /> Mostrar senha
      </Button>
      {erro && <span role="alert" className="text-xs text-danger">{erro}</span>}
    </span>
  );
}

/** Configuração do relatório diário de certificados aos administradores. */
export function RelatorioCertForm({ ativo, dias }: { ativo: boolean; dias: number }) {
  const [estado, acao, pend] = useActionState(salvarRelatorioCert, null);
  const [envio, enviar, enviando] = useActionState(enviarRelatorioCertAgora, null);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <form action={acao} className="flex flex-wrap items-end gap-4">
        <label className="flex h-9.5 items-center gap-2.5 text-sm"><input type="checkbox" name="ativo" defaultChecked={ativo} /> Enviar todo dia às 07:15</label>
        <Field label="Incluir os que vencem em até (dias)" htmlFor="rel-dias">
          <Input id="rel-dias" name="dias" type="number" min={0} max={60} defaultValue={dias} className="w-28" />
        </Field>
        <Button type="submit" carregando={pend}>Salvar</Button>
        <Msg e={estado} />
      </form>
      <form action={enviar} className="flex flex-wrap items-center gap-3">
        <Msg e={envio} />
        <Button type="submit" variante="secondary" carregando={enviando}><Send aria-hidden /> Enviar relatório agora</Button>
      </form>
    </div>
  );
}

export function AcaoCert({ id, acao, rotulo, perigo }: { id: number; acao: "renovado" | "reativar" | "excluir"; rotulo: string; perigo?: boolean }) {
  const [estado, fazer, pend] = useActionState(acaoCertificado, null);
  return (
    <form action={fazer} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="acao" value={acao} />
      <Button type="submit" tamanho="sm" variante={perigo ? "danger" : "secondary"} carregando={pend}>{rotulo}</Button>
      {estado && !estado.ok && <Msg e={estado} />}
    </form>
  );
}

export function EnviarAvisos() {
  const [estado, fazer, pend] = useActionState(enviarAvisosCertificados, null);
  return (
    <form action={fazer} className="flex items-center gap-2">
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Enviar avisos devidos agora</Button>
      <Msg e={estado} />
    </form>
  );
}
