"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button, botaoClasses } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { importarEmpresas } from "./actions";

export default function ImportarEmpresasPage() {
  const [rel, acao, enviando] = useActionState(importarEmpresas, null);
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-lg font-semibold">Importar empresas</h1>
      <div className="space-y-2 rounded-lg bg-surface p-5 text-sm shadow-sm">
        <p>
          Baixe a planilha modelo, preencha uma empresa por linha e salve como CSV (Excel → Salvar como → CSV). Só{" "}
          <strong>CNPJ</strong> e <strong>Razão social</strong> são obrigatórios; as demais colunas completam o cadastro, o contato, as tags e os
          responsáveis.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-text-muted">
          <li>Datas como 31/12/2024; honorários como 1.500,00; “Ativa?” e “Empresa Isenta” com Sim ou Não (inativa entra com o motivo “{"Inativa na planilha de importação"}”).</li>
          <li>Regime e responsáveis precisam existir no GuiaPro com o mesmo nome (maiúsculas e acentos não importam). Regime composto do Acessórias, como “Lucro Presumido - MATRIZ”, entra no regime cujo nome é o começo do texto.</li>
          <li>As colunas depois de “Tags” são departamentos: em cada uma, informe o nome ou o e-mail do usuário responsável pela empresa naquele departamento. O responsável precisa já ser usuário do GuiaPro (cadastre a equipe antes de importar); departamento que ainda não existe é criado na importação.</li>
          <li>Tags e departamentos do contato: separe por vírgula (departamentos que não existem também são criados). Para mais de um contato, repita a linha da empresa com o outro contato.</li>
          <li>Grupo de Empresas: grupo que ainda não existe em Grupos é criado na importação; vazio = “Geral”.</li>
          <li>Outros identificadores vão para CEI/CNO (até 20 caracteres); textos maiores vão para os comentários.</li>
          <li>Empresas com CNPJ já cadastrado são ignoradas. Quando o regime bate com um cadastrado, as obrigações padrão dele já entram na empresa.</li>
        </ul>
        <a href="/modelo-empresas.csv" download className="text-link underline">Baixar planilha modelo</a>
      </div>
      <form action={acao} className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
        <Field label="Arquivo CSV" htmlFor="arquivo">
          <input id="arquivo" name="arquivo" type="file" accept=".csv,text/csv" required className="text-sm" />
        </Field>
        <div className="flex gap-3">
          <Button type="submit" variante="primary" carregando={enviando}>Importar</Button>
          <Link href="/empresas" className={botaoClasses("ghost")}>Voltar</Link>
        </div>
      </form>
      {rel && (
        <section role="status" className="space-y-2 rounded-lg bg-surface p-5 text-sm shadow-sm">
          {rel.msg ? (
            <p className="text-danger">{rel.msg}</p>
          ) : (
            <p>
              <strong>{rel.importadas}</strong> importada(s) · {rel.contatos} contato(s) · {rel.ignoradas} já existia(m)
              {rel.erros.length > 0 && <> · <span className="text-danger">{rel.erros.length} aviso(s)</span></>}
            </p>
          )}
          {rel.departamentosCriados.length > 0 && (
            <p className="text-text-muted">
              Departamento(s) criado(s): {rel.departamentosCriados.join(", ")}. Confira o responsável padrão e o horário de envio deles em Configurações.
            </p>
          )}
          {rel.gruposCriados.length > 0 && (
            <p className="text-text-muted">Grupo(s) de empresas criado(s): {rel.gruposCriados.join(", ")}.</p>
          )}
          {rel.erros.length > 0 && (
            <ul className="max-h-64 list-disc overflow-auto pl-5 text-xs text-text-muted">
              {rel.erros.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
