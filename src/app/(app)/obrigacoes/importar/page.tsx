"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button, botaoClasses } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { importarObrigacoes } from "./actions";

export default function ImportarObrigacoesPage() {
  const [rel, acao, enviando] = useActionState(importarObrigacoes, null);
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-lg font-semibold">Importar obrigações</h1>
      <div className="space-y-2 rounded-lg bg-surface p-5 text-sm shadow-sm">
        <p>
          Baixe a planilha modelo e preencha uma obrigação por linha (Excel .xlsx ou .xls; a exportação do Acessórias serve direto). Só{" "}
          <strong>Nome da Obrigação</strong> e <strong>Departamento e Responsável</strong> são obrigatórios.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-text-muted">
          <li>Entrega de cada mês: “Não tem” (ou vazio), “5º dia útil”, “Último dia útil” ou “Todo dia 20” (também vale só “20”).</li>
          <li>Departamento: o nome do departamento; em “Fiscal - Fulano”, vale “Fiscal”. Departamento que ainda não existe é criado na importação (o responsável de cada empresa continua sendo definido no cadastro da empresa).</li>
          <li>Dias antes: número; tipo “Úteis” ou “Corridos”. Prazos fixos em dias não úteis: “Antecipar”, “Postergar” ou “Manter”.</li>
          <li>Competência: “Mês anterior”, “2 meses antes”, “3 meses antes”, “Mesmo mês”, “Mês seguinte”, “Ano anterior” ou “Ano corrente”.</li>
          <li>Sábado é útil?, Exigir Robô?, Passível de multa?, Alerta guia não lida? e Ativa?: Sim ou Não. Sem mininome, entra o começo do nome.</li>
          <li>Obrigações com nome já cadastrado são ignoradas. Depois de importar, marque os regimes e aloque nas empresas pela tela da obrigação.</li>
        </ul>
        <a href="/modelo-obrigacoes.xlsx" download className="text-link underline">Baixar planilha modelo</a>
      </div>
      <form action={acao} className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
        <Field label="Planilha (.xlsx ou .xls)" htmlFor="arquivo">
          <input id="arquivo" name="arquivo" type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" required className="text-sm" />
        </Field>
        <div className="flex gap-3">
          <Button type="submit" variante="primary" carregando={enviando}>Importar</Button>
          <Link href="/obrigacoes" className={botaoClasses("ghost")}>Voltar</Link>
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
          {rel.departamentosCriados.length > 0 && (
            <p className="text-text-muted">
              Departamento(s) criado(s): {rel.departamentosCriados.join(", ")}. Confira o responsável padrão e o horário de envio deles em Configurações.
            </p>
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
