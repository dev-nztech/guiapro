"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { Repeat } from "lucide-react";
import { salvarObrigacao } from "./actions";
import { Button, botaoClasses } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { RegraMes } from "@/lib/prazos";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function codificar(r: RegraMes): string {
  if (r.tipo === "nao_tem") return "nao_tem";
  if (r.tipo === "ultimo_dia_util") return "ultimo";
  return `${r.tipo === "dia_util" ? "util" : "fixo"}:${r.dia}`;
}

function OpcoesPrazo() {
  return (
    <>
      <option value="nao_tem">Sem entrega</option>
      <optgroup label="Dia útil">
        {Array.from({ length: 20 }, (_, i) => (
          <option key={i} value={`util:${i + 1}`}>{i + 1}º dia útil</option>
        ))}
        <option value="ultimo">Último dia útil</option>
      </optgroup>
      <optgroup label="Dia fixo">
        {Array.from({ length: 31 }, (_, i) => (
          <option key={i} value={`fixo:${i + 1}`}>Dia {String(i + 1).padStart(2, "0")}</option>
        ))}
      </optgroup>
    </>
  );
}

export interface ObrigacaoInicial {
  id?: number;
  nome: string;
  mininome: string;
  departamentoId?: number;
  grupoId?: number | null;
  tipo: "obrigacao" | "tarefa_agendada";
  tempoPrevistoMin: number;
  lembrarDiasAntes: number;
  tipoDiasAntes: "uteis" | "corridos";
  diaNaoUtil: "antecipar" | "postergar" | "manter";
  competenciaRef: string;
  sabadoUtil: boolean;
  exigirRobo: boolean;
  passivelMulta: boolean;
  alertaGuiaNaoLida: boolean;
  ativa: boolean;
  comentarioPadrao: string | null;
  prazos: RegraMes[];
  regimeIds: number[];
}

export function ObrigacaoForm({
  inicial,
  departamentos,
  regimes,
  grupos = [],
}: {
  inicial: ObrigacaoInicial;
  departamentos: { id: number; nome: string }[];
  regimes: { id: number; nome: string }[];
  grupos?: { id: number; nome: string }[];
}) {
  const [estado, acao, salvando] = useActionState(salvarObrigacao, null);
  const [meses, setMeses] = useState(inicial.prazos.map(codificar));
  const e = estado?.erros ?? {};

  return (
    <form action={acao} className="space-y-6">
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
      {estado?.msg && <p role="alert" className="text-sm text-danger">{estado.msg}</p>}

      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-3">
        <Field label="Nome da obrigação" htmlFor="nome" erro={e.nome}>
          <Input id="nome" name="nome" defaultValue={inicial.nome} required />
        </Field>
        <Field label="Nome curto" htmlFor="mininome" dica="Aparece em relatórios e colunas estreitas" erro={e.mininome}>
          <Input id="mininome" name="mininome" defaultValue={inicial.mininome} maxLength={30} required />
        </Field>
        <Field label="Departamento" htmlFor="departamentoId" erro={e.departamentoId}>
          <Select id="departamentoId" name="departamentoId" defaultValue={inicial.departamentoId ?? ""} required>
            <option value="" disabled>Escolha…</option>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </Select>
        </Field>
        <Field
          label="Grupo de obrigações"
          htmlFor="grupoId"
          dica={<>Para filtrar a lista de entregas por conjunto · <Link href="/grupos#obrigacoes" className="text-link hover:underline">Cadastrar grupos</Link></>}
        >
          <Select id="grupoId" name="grupoId" defaultValue={inicial.grupoId ?? ""}>
            <option value="">—</option>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </Select>
        </Field>
        <Field label="Tipo" htmlFor="tipo" dica="Tarefa agendada: data própria por empresa, definida ao alocar">
          <Select id="tipo" name="tipo" defaultValue={inicial.tipo}>
            <option value="obrigacao">Obrigação</option>
            <option value="tarefa_agendada">Tarefa agendada</option>
          </Select>
        </Field>
        <Field label="Competência refere-se a" htmlFor="competenciaRef" dica="Em relação ao mês em que vence">
          <Select id="competenciaRef" name="competenciaRef" defaultValue={inicial.competenciaRef}>
            <option value="mes_anterior">Mês anterior</option>
            <option value="2_meses_antes">2 meses antes</option>
            <option value="3_meses_antes">3 meses antes</option>
            <option value="mes_atual">Mesmo mês</option>
            <option value="mes_seguinte">Mês seguinte</option>
            <option value="ano_anterior">Ano anterior</option>
            <option value="ano_atual">Ano corrente</option>
          </Select>
        </Field>
        <Field label="Tempo previsto (min)" htmlFor="tempoPrevistoMin">
          <Input id="tempoPrevistoMin" name="tempoPrevistoMin" type="number" min={0} defaultValue={inicial.tempoPrevistoMin} />
        </Field>
      </section>

      <section className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Regras de prazo</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Avisar o responsável" htmlFor="lembrarDiasAntes" dica="Dias antes do prazo legal (vira o prazo técnico)">
            <Input id="lembrarDiasAntes" name="lembrarDiasAntes" type="number" min={0} max={180} defaultValue={inicial.lembrarDiasAntes} />
          </Field>
          <Field label="Contar esses dias como" htmlFor="tipoDiasAntes">
            <Select id="tipoDiasAntes" name="tipoDiasAntes" defaultValue={inicial.tipoDiasAntes}>
              <option value="uteis">Dias úteis</option>
              <option value="corridos">Dias corridos</option>
            </Select>
          </Field>
          <Field label="Dia fixo que cai em dia não útil" htmlFor="diaNaoUtil">
            <Select id="diaNaoUtil" name="diaNaoUtil" defaultValue={inicial.diaNaoUtil}>
              <option value="antecipar">Antecipar para o dia útil anterior</option>
              <option value="postergar">Adiar para o próximo dia útil</option>
              <option value="manter">Manter a data</option>
            </Select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="sabadoUtil" defaultChecked={inicial.sabadoUtil} /> Sábado conta como dia útil
          </label>
        </div>

        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-text-muted">Prazo legal em cada mês</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={botaoClasses("ghost", "sm")} onClick={() => setMeses(Array(12).fill(meses[0]))}>
              <Repeat className="size-3" aria-hidden /> Repetir janeiro em todos os meses
            </button>
            <label className="flex items-center gap-1 text-xs">
              Anual: só em
              <select
                aria-label="Mês da obrigação anual"
                defaultValue=""
                onChange={(ev) => {
                  if (!ev.target.value) return;
                  const i = Number(ev.target.value);
                  setMeses((m) => m.map((x, j) => (j === i ? x : "nao_tem")));
                  ev.target.value = "";
                }}
                className="rounded border border-border-input bg-surface px-1 py-0.5"
              >
                <option value="">escolha o mês…</option>
                {MESES.map((nome, i) => <option key={nome} value={i}>{nome}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MESES.map((nome, i) => (
            <Field key={nome} label={nome} htmlFor={`mes_${i + 1}`}>
              <Select
                id={`mes_${i + 1}`}
                name={`mes_${i + 1}`}
                value={meses[i]}
                onChange={(ev) => setMeses((m) => m.map((x, j) => (j === i ? ev.target.value : x)))}
              >
                <OpcoesPrazo />
              </Select>
            </Field>
          ))}
        </div>
        {e.meses && <p className="text-xs text-danger">{e.meses}</p>}
      </section>

      <section className="space-y-2 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Obrigação padrão nos regimes</h2>
        <p className="text-xs text-text-muted">Empresas desses regimes já vêm com esta obrigação marcada no cadastro.</p>
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">Regimes tributários</legend>
          {regimes.map((r) => (
            <label key={r.id} className="flex items-center gap-2">
              <input type="checkbox" name="regimes" value={r.id} defaultChecked={inicial.regimeIds.includes(r.id)} /> {r.nome}
            </label>
          ))}
        </fieldset>
      </section>

      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-2">
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="passivelMulta" defaultChecked={inicial.passivelMulta} /> Gera multa se entregue com atraso</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="exigirRobo" defaultChecked={inicial.exigirRobo} /> Baixa só por automação (bloqueia baixa manual rápida)</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="alertaGuiaNaoLida" defaultChecked={inicial.alertaGuiaNaoLida} /> Mostrar aviso de guia não lida pelo cliente</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="ativa" defaultChecked={inicial.ativa} /> Ativa (gera demandas)</label>
        </div>
        <Field label="Instruções para quem executa" htmlFor="comentarioPadrao">
          <Textarea id="comentarioPadrao" name="comentarioPadrao" defaultValue={inicial.comentarioPadrao ?? ""} rows={4} />
        </Field>
      </section>

      <div className="flex gap-3">
        <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
        <Link href="/obrigacoes" className={botaoClasses("ghost")}>Cancelar</Link>
      </div>
    </form>
  );
}
