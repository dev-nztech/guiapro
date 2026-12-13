"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { confirmarEnvio } from "@/components/ui/confirmacao";
import { removerMicrosoft365, salvarMicrosoft365, testarMicrosoft365, type Estado } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <p role={e.ok ? "status" : "alert"} className={`text-sm ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</p>;
}

export interface DadosMicrosoft {
  tenantId: string;
  clientId: string;
  segredoFinal: string | null;
  segredoVence: string;
  modo: string;
}

export function Microsoft365Form({ v }: { v: DadosMicrosoft }) {
  const [salvo, salvar, salvando] = useActionState(salvarMicrosoft365, null);
  const [testado, testar, testando] = useActionState(testarMicrosoft365, null);
  const erros = { ...testado?.erros, ...salvo?.erros };
  return (
    <form action={salvar} className="space-y-5">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Field label="ID do diretório (locatário)" htmlFor="tenantId" erro={erros.tenantId} dica="Azure → Microsoft Entra ID → Visão geral">
          <Input id="tenantId" name="tenantId" defaultValue={v.tenantId} placeholder="00000000-0000-0000-0000-000000000000" autoComplete="off" spellCheck={false} required />
        </Field>
        <Field label="ID do aplicativo (cliente)" htmlFor="clientId" erro={erros.clientId} dica="Registros de aplicativo → GuiaPro → Visão geral">
          <Input id="clientId" name="clientId" defaultValue={v.clientId} placeholder="00000000-0000-0000-0000-000000000000" autoComplete="off" spellCheck={false} required />
        </Field>
        <Field label="Valor do segredo do cliente" htmlFor="segredo" erro={erros.segredo}
          dica={v.segredoFinal ? `Salvo (termina em …${v.segredoFinal}). Deixe em branco para manter.` : "Certificados e segredos → valor (aparece só na hora em que é criado)"}>
          <Input id="segredo" name="segredo" type="password" autoComplete="new-password" spellCheck={false} placeholder={v.segredoFinal ? `••••••••${v.segredoFinal}` : ""} />
        </Field>
        <Field label="Segredo vence em" htmlFor="segredoVence" erro={erros.segredoVence} dica="A data que o Azure mostra no segredo. O GuiaPro avisa 30 dias antes.">
          <Input id="segredoVence" name="segredoVence" type="date" defaultValue={v.segredoVence} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Quem pode entrar com Microsoft" htmlFor="modo" erro={erros.modo}>
            <Select id="modo" name="modo" defaultValue={v.modo}>
              <option value="desligado">Ninguém (login com Microsoft desligado)</option>
              <option value="cadastrados">Só usuários já cadastrados no GuiaPro, pelo mesmo e-mail da conta Microsoft</option>
              <option value="automatico">Qualquer conta da organização: quem não existir é cadastrado como Contador</option>
            </Select>
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        <div className="mr-auto space-y-1"><Msg e={testado} /><Msg e={salvo} /></div>
        <Button type="submit" formAction={testar} variante="secondary" carregando={testando}>Testar conexão</Button>
        <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
      </div>
    </form>
  );
}

export function RemoverMicrosoft365() {
  const [estado, remover, removendo] = useActionState(removerMicrosoft365, null);
  return (
    <form action={remover} className="flex flex-wrap items-center gap-3"
      onSubmit={(e) => confirmarEnvio(e, { titulo: "Remover integração", mensagem: "O botão \"Entrar com Microsoft\" deixa de aparecer e as credenciais são apagadas. Os usuários continuam entrando com login e senha.", confirmar: "Remover", perigo: true })}>
      <Button type="submit" variante="danger" tamanho="sm" carregando={removendo}>Remover integração</Button>
      <Msg e={estado} />
    </form>
  );
}
