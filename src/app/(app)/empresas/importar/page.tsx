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
          Envie um CSV (Excel → Salvar como → CSV) com as colunas <code>cnpj</code> e <code>razao_social</code>. Opcionais:{" "}
          <code>nome_fantasia</code>, <code>codigo</code>, <code>cidade</code>, <code>uf</code>, <code>ibge</code>, <code>regime</code>, <code>grupo</code>.
        </p>
        <p className="text-text-muted">
          Empresas com CNPJ já cadastrado são ignoradas. Quando o regime bate com um cadastrado, as obrigações padrão dele já entram na empresa.
        </p>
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
              <strong>{rel.importadas}</strong> importada(s) · {rel.ignoradas} já existia(m)
              {rel.erros.length > 0 && <> · <span className="text-danger">{rel.erros.length} aviso(s)</span></>}
            </p>
          )}
          {rel.erros.length > 0 && (
            <ul className="max-h-64 list-disc overflow-auto pl-5 text-xs text-text-muted">
              {rel.erros.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
