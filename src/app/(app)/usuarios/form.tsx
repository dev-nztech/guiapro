"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { Button, botaoClasses } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { padraoPorTipo, rotulosTipo, type Permissoes, type TipoUsuario } from "@/lib/permissoes";
import { salvarUsuario } from "./actions";

export interface UsuarioInicial {
  id?: number;
  nome: string;
  login: string;
  papel: "admin" | "colaborador";
  tipo: TipoUsuario;
  podeDispensar: "nao" | "sim" | "sim_justificativa" | "massa";
  ativo: boolean;
  perm: Permissoes;
  acessoDias?: string | null;
  acessoInicio?: string | null;
  acessoFim?: string | null;
  totpAtivo?: boolean;
  /** expediente padrão do escritório, mostrado como dica */
  expedientePadrao?: string;
  restricoes?: { tipo: "departamento" | "grupo" | "tag"; valor: string }[];
}

export interface OpcoesRestricao { departamentos: { id: number; nome: string }[]; grupos: string[]; tags: { id: number; nome: string }[] }
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function UsuarioForm({ inicial, opcoes }: { inicial: UsuarioInicial; opcoes: OpcoesRestricao }) {
  const [estado, acao, salvando] = useActionState(salvarUsuario, null);
  const [perm, setPerm] = useState<Permissoes>(inicial.perm);
  const [papel, setPapel] = useState(inicial.papel);
  const e = estado?.erros ?? {};
  const tem = (tipo: string, valor: string | number) => (inicial.restricoes ?? []).some((r) => r.tipo === tipo && r.valor === String(valor));
  const diasMarcados = inicial.acessoDias ? inicial.acessoDias.split(",").map(Number) : [0, 1, 2, 3, 4, 5, 6];
  const set = <K extends keyof Permissoes>(k: K, v: Permissoes[K]) => setPerm((p) => ({ ...p, [k]: v }));

  return (
    <form action={acao} className="space-y-4">
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
      {estado?.msg && <p role="alert" className="text-sm text-danger">{estado.msg}</p>}

      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-3">
        <Field label="Nome" htmlFor="nome" erro={e.nome}><Input id="nome" name="nome" defaultValue={inicial.nome} required /></Field>
        <Field label="Login" htmlFor="login" dica="Pode ser o e-mail" erro={e.login}><Input id="login" name="login" defaultValue={inicial.login} required /></Field>
        <Field label={inicial.id ? "Nova senha (em branco = manter)" : "Senha"} htmlFor="senha" erro={e.senha}>
          <Input id="senha" name="senha" type="password" autoComplete="new-password" required={!inicial.id} />
        </Field>
        <Field label="Tipo" htmlFor="tipo" dica="Ao trocar, as permissões abaixo voltam ao padrão do tipo">
          <Select id="tipo" name="tipo" defaultValue={inicial.tipo} onChange={(ev) => setPerm(padraoPorTipo[ev.target.value as TipoUsuario])}>
            {Object.entries(rotulosTipo).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </Select>
        </Field>
        <Field label="Acesso" htmlFor="papel">
          <Select id="papel" name="papel" value={papel} onChange={(ev) => setPapel(ev.target.value as "admin" | "colaborador")}>
            <option value="colaborador">Conforme as permissões abaixo</option>
            <option value="admin">Administrador (acesso total)</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={inicial.ativo} /> Ativo
        </label>
      </section>

      <fieldset disabled={papel === "admin"} className="space-y-4 rounded-lg bg-surface p-5 shadow-sm disabled:opacity-60">
        <legend className="sr-only">Permissões</legend>
        <h2 className="text-sm font-semibold">Permissões {papel === "admin" && <span className="font-normal text-text-muted">(administrador tem todas)</span>}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Demandas que vê na lista" htmlFor="p_demandas">
            <Select id="p_demandas" name="p_demandas" value={perm.demandas} onChange={(ev) => set("demandas", ev.target.value as Permissoes["demandas"])}>
              <option value="proprias">Só as dele</option>
              <option value="empresas_resp">As dele + das empresas em que é responsável</option>
              <option value="todas">Todas</option>
            </Select>
          </Field>
          <Field label="Dispensar demandas" htmlFor="podeDispensar">
            <Select id="podeDispensar" name="podeDispensar" defaultValue={inicial.podeDispensar}>
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
              <option value="sim_justificativa">Sim, com justificativa obrigatória</option>
              <option value="massa">Sim, inclusive em lote</option>
            </Select>
          </Field>
          <Field label="Obrigações" htmlFor="p_obrigacoes">
            <Select id="p_obrigacoes" name="p_obrigacoes" value={perm.obrigacoes} onChange={(ev) => set("obrigacoes", Number(ev.target.value) as Permissoes["obrigacoes"])}>
              <option value={0}>Sem acesso</option>
              <option value={1}>Ver a lista</option>
              <option value={2}>+ alocar em empresas</option>
              <option value={3}>+ avulsa, retroativa e gerar demandas</option>
              <option value={4}>+ cadastrar e editar</option>
            </Select>
          </Field>
          <Field label="Empresas" htmlFor="p_empresas">
            <Select id="p_empresas" name="p_empresas" value={perm.empresas} onChange={(ev) => set("empresas", Number(ev.target.value) as Permissoes["empresas"])}>
              <option value={0}>Sem acesso</option>
              <option value={1}>Ver</option>
              <option value={2}>Cadastrar, editar, contatos, tags, importar</option>
            </Select>
          </Field>
          <Field label="Departamentos e regimes" htmlFor="p_departamentos">
            <Select id="p_departamentos" name="p_departamentos" value={perm.departamentos} onChange={(ev) => set("departamentos", Number(ev.target.value) as Permissoes["departamentos"])}>
              <option value={0}>Sem acesso</option>
              <option value={1}>Ver</option>
              <option value={2}>Cadastrar e editar</option>
            </Select>
          </Field>
          <Field label="Gestão de processos" htmlFor="p_processos">
            <Select id="p_processos" name="p_processos" value={perm.processos} onChange={(ev) => set("processos", Number(ev.target.value) as Permissoes["processos"])}>
              <option value={0}>Sem acesso</option>
              <option value={1}>Os dele (gestor ou com passo)</option>
              <option value={2}>Todos: ver, iniciar e tocar</option>
              <option value={3}>+ modelos, recorrentes e excluir</option>
            </Select>
          </Field>
          <Field label="Solicitações" htmlFor="p_solicitacoes">
            <Select id="p_solicitacoes" name="p_solicitacoes" value={perm.solicitacoes} onChange={(ev) => set("solicitacoes", Number(ev.target.value) as Permissoes["solicitacoes"])}>
              <option value={0}>Sem acesso</option>
              <option value={1}>As dele (responsável ou que abriu)</option>
              <option value={2}>Todas + respostas padrão e portal do cliente</option>
            </Select>
          </Field>
          <Field label="AC Docs (cobrança de documentos)" htmlFor="p_documentos">
            <Select id="p_documentos" name="p_documentos" value={perm.documentos} onChange={(ev) => set("documentos", Number(ev.target.value) as Permissoes["documentos"])}>
              <option value={0}>Sem acesso</option>
              <option value={1}>Ver, validar, recusar e dispensar</option>
              <option value={2}>+ matrizes, links, lembretes e lote</option>
            </Select>
          </Field>
          <div className="flex flex-col justify-end gap-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="p_relatorios" checked={perm.relatorios} onChange={(ev) => set("relatorios", ev.target.checked)} /> Relatórios gerenciais</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="p_alterarPrazos" checked={perm.alterarPrazos} onChange={(ev) => set("alterarPrazos", ev.target.checked)} /> Alterar prazos e responsáveis, desfazer baixas</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="p_verHonorarios" checked={perm.verHonorarios} onChange={(ev) => set("verHonorarios", ev.target.checked)} /> Ver e alterar honorários</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="p_usuarios" checked={perm.usuarios} onChange={(ev) => set("usuarios", ev.target.checked)} /> Usuários e permissões</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="p_configuracoes" checked={perm.configuracoes} onChange={(ev) => set("configuracoes", ev.target.checked)} /> Configurações e feriados</label>
          </div>
        </div>
      </fieldset>
      {/* campos desabilitados não vão no formulário: reenviar os valores quando for administrador */}
      {papel === "admin" &&
        Object.entries(perm).map(([k, v]) =>
          typeof v === "boolean" ? (v ? <input key={k} type="hidden" name={`p_${k}`} value="on" /> : null) : <input key={k} type="hidden" name={`p_${k}`} value={String(v)} />,
        )}
      {papel === "admin" && <input type="hidden" name="podeDispensar" value="massa" />}

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Filtros forçados <span className="font-normal text-text-muted">(nada marcado = sem restrição; não vale para administrador)</span></h2>
        <p className="text-xs text-text-muted">O usuário só vê demandas e empresas que atendem a todos os filtros marcados abaixo, mesmo que a permissão permita ver mais.</p>
        <div className="grid gap-4 md:grid-cols-3">
          <fieldset className="space-y-1 text-sm">
            <legend className="mb-1 text-xs font-semibold">Departamentos (inclui sub-departamentos)</legend>
            {opcoes.departamentos.map((d) => <label key={d.id} className="flex items-center gap-2"><input type="checkbox" name="r_departamento" value={d.id} defaultChecked={tem("departamento", d.id)} /> {d.nome}</label>)}
          </fieldset>
          <fieldset className="space-y-1 text-sm">
            <legend className="mb-1 text-xs font-semibold">Grupos de empresas</legend>
            {opcoes.grupos.map((g) => <label key={g} className="flex items-center gap-2"><input type="checkbox" name="r_grupo" value={g} defaultChecked={tem("grupo", g)} /> {g}</label>)}
          </fieldset>
          <fieldset className="space-y-1 text-sm">
            <legend className="mb-1 text-xs font-semibold">Tags de empresas</legend>
            {opcoes.tags.length === 0 && <span className="text-xs text-text-muted">Nenhuma tag cadastrada.</span>}
            {opcoes.tags.map((tg) => <label key={tg.id} className="flex items-center gap-2"><input type="checkbox" name="r_tag" value={tg.id} defaultChecked={tem("tag", tg.id)} /> {tg.nome}</label>)}
          </fieldset>
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Dias e horário de acesso <span className="font-normal text-text-muted">(não vale para administrador)</span></h2>
        <div className="flex flex-wrap items-end gap-4 text-sm">
          <fieldset className="flex flex-wrap gap-3">
            <legend className="sr-only">Dias</legend>
            {DIAS.map((d, i) => <label key={d} className="flex items-center gap-1"><input type="checkbox" name="acessoDias" value={i} defaultChecked={diasMarcados.includes(i)} /> {d}</label>)}
          </fieldset>
          <Field label="Das" htmlFor="acessoInicio"><Input id="acessoInicio" name="acessoInicio" type="time" defaultValue={inicial.acessoInicio?.slice(0, 5) ?? ""} /></Field>
          <Field label="Até" htmlFor="acessoFim"><Input id="acessoFim" name="acessoFim" type="time" defaultValue={inicial.acessoFim?.slice(0, 5) ?? ""} /></Field>
          <span className="pb-2 text-xs text-text-muted">{inicial.expedientePadrao ? `Expediente padrão do escritório: ${inicial.expedientePadrao}. ` : ""}Horário vazio = qualquer hora. Fora da janela, o login é recusado e quem estiver logado é desconectado.</span>
        </div>
        {inicial.totpAtivo && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="remover2fa" /> Remover a verificação em duas etapas (o usuário perdeu o celular)</label>
        )}
      </section>

      <div className="flex gap-3">
        <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
        <Link href="/usuarios" className={botaoClasses("ghost")}>Cancelar</Link>
      </div>
    </form>
  );
}
