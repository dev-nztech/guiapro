"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { salvarEmpresa } from "./actions";
import { Button, botaoClasses } from "@/components/ui/button";
import { Search } from "lucide-react";
import { AcaoAlinhada, Field, Input, Select } from "@/components/ui/field";
import { formatarDocumento } from "@/lib/formato";
import { consultarCnpj } from "./cnpj-actions";

export interface EmpresaInicial {
  id?: number;
  cnpjCpf: string;
  razaoSocial: string;
  nomeFantasia: string;
  codigoInterno: number | null;
  cidade: string | null;
  uf: string | null;
  municipioIbge: string | null;
  regimeId: number | null;
  grupo: string;
  ativa: boolean;
  motivoInativacao: string | null;
  obrigacaoIds: number[];
  responsaveis: Record<number, number>;
  endereco?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cep?: string | null;
  inscricaoEstadual?: string | null;
  ieIsenta?: boolean;
  inscricaoMunicipal?: string | null;
  dataInscricaoMunicipal?: string | null;
  nire?: string | null;
  telefones?: string | null;
  website?: string | null;
  dataAbertura?: string | null;
  clienteDesde?: string | null;
  clienteAte?: string | null;
  observacoes?: string | null;
  honorarioCentavos?: number | null;
  tags?: string[];
  apelido?: string | null;
  ceiCno?: string | null;
  cpfResponsavel?: string | null;
  envioUnificado?: boolean;
  bloquearEnvio?: boolean;
}

interface Props {
  inicial: EmpresaInicial;
  obrigacoes: { id: number; nome: string }[];
  departamentos: { id: number; nome: string; responsavelPadraoId: number | null }[];
  usuarios: { id: number; nome: string }[];
  regimes: { id: number; nome: string }[];
  regimeObrigacoes: Record<number, number[]>;
  tagsDisponiveis: string[];
  verHonorarios: boolean;
  grupos: string[];
}

export function EmpresaForm({ inicial, obrigacoes, departamentos, usuarios, regimes, regimeObrigacoes, tagsDisponiveis, verHonorarios, grupos }: Props) {
  const [estado, acao, salvando] = useActionState(salvarEmpresa, null);
  const [ativa, setAtiva] = useState(inicial.ativa);
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set(inicial.obrigacaoIds));
  const marcarDoRegime = (regimeId: number) =>
    setMarcadas((m) => new Set([...m, ...(regimeObrigacoes[regimeId] ?? [])]));
  const e = estado?.erros ?? {};
  return (
    <form action={acao} className="space-y-6">
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
      {estado?.msg && <p role="alert" className="text-sm text-danger">{estado.msg}</p>}

      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-3">
        <Field label="CNPJ / CPF" htmlFor="cnpjCpf" erro={e.cnpjCpf}>
          <Input id="cnpjCpf" name="cnpjCpf" defaultValue={formatarDocumento(inicial.cnpjCpf)} required inputMode="numeric" autoComplete="off" />
        </Field>
        <Field label="Razão social" htmlFor="razaoSocial" erro={e.razaoSocial}>
          <Input id="razaoSocial" name="razaoSocial" defaultValue={inicial.razaoSocial} required />
        </Field>
        <Field label="Nome fantasia" htmlFor="nomeFantasia" dica="Em branco = repete a razão social">
          <Input id="nomeFantasia" name="nomeFantasia" defaultValue={inicial.nomeFantasia} />
        </Field>
        <Field label="Apelido" htmlFor="apelido" dica="Como a equipe chama a empresa (entra na busca)">
          <Input id="apelido" name="apelido" defaultValue={inicial.apelido ?? ""} maxLength={100} />
        </Field>
        <AcaoAlinhada className="self-start md:col-span-2"><ConsultaCnpj /></AcaoAlinhada>
        <Field label="Código interno" htmlFor="codigoInterno" erro={e.codigoInterno}>
          <Input id="codigoInterno" name="codigoInterno" type="number" min={1} defaultValue={inicial.codigoInterno ?? ""} />
        </Field>
        <Field label="Regime tributário" htmlFor="regimeId">
          <Select id="regimeId" name="regimeId" defaultValue={inicial.regimeId ?? ""} onChange={(ev) => ev.target.value && marcarDoRegime(Number(ev.target.value))}>
            <option value="">—</option>
            {regimes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </Select>
        </Field>
        <Field
          label="Grupo de empresas"
          htmlFor="grupo"
          erro={e.grupo}
          dica={<Link href="/grupos#empresas" className="text-link hover:underline">Cadastrar grupos</Link>}
        >
          <Select id="grupo" name="grupo" defaultValue={inicial.grupo}>
            {/* grupo antigo que não está no cadastro continua visível até ser trocado */}
            {[...grupos, ...(grupos.some((g) => g.toLowerCase() === inicial.grupo.toLowerCase()) ? [] : [inicial.grupo])].map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </Select>
        </Field>
        <Field label="Cidade" htmlFor="cidade">
          <Input id="cidade" name="cidade" defaultValue={inicial.cidade ?? ""} />
        </Field>
        <Field label="UF" htmlFor="uf" erro={e.uf}>
          <Input id="uf" name="uf" maxLength={2} defaultValue={inicial.uf ?? ""} />
        </Field>
        <Field label="Código IBGE do município" htmlFor="municipioIbge" dica="Para feriados municipais" erro={e.municipioIbge}>
          <Input id="municipioIbge" name="municipioIbge" inputMode="numeric" maxLength={7} defaultValue={inicial.municipioIbge ?? ""} />
        </Field>
        <label className="flex items-center gap-2 text-sm" title="Junta num só e-mail as guias de todos os departamentos">
          <input type="checkbox" name="envioUnificado" defaultChecked={inicial.envioUnificado} /> Envio unificado das guias (todos os departamentos juntos)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="bloquearEnvio" defaultChecked={inicial.bloquearEnvio} /> Não enviar e-mails a esta empresa
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="ativa" checked={ativa} onChange={(ev) => setAtiva(ev.target.checked)} /> Empresa ativa
        </label>
        {!ativa && (
          <Field label="Motivo da inativação" htmlFor="motivoInativacao" erro={e.motivoInativacao}>
            <Input id="motivoInativacao" name="motivoInativacao" defaultValue={inicial.motivoInativacao ?? ""} />
          </Field>
        )}
      </section>

      <section className="grid gap-4 rounded-lg bg-surface p-5 shadow-sm md:grid-cols-4">
        <h2 className="text-sm font-semibold md:col-span-4">Endereço, inscrições e relacionamento</h2>
        <Field label="Endereço" htmlFor="endereco"><Input id="endereco" name="endereco" defaultValue={inicial.endereco ?? ""} /></Field>
        <Field label="Número" htmlFor="numero"><Input id="numero" name="numero" defaultValue={inicial.numero ?? ""} /></Field>
        <Field label="Complemento" htmlFor="complemento"><Input id="complemento" name="complemento" defaultValue={inicial.complemento ?? ""} /></Field>
        <Field label="Bairro" htmlFor="bairro"><Input id="bairro" name="bairro" defaultValue={inicial.bairro ?? ""} /></Field>
        <Field label="CEP" htmlFor="cep" erro={e.cep}><Input id="cep" name="cep" inputMode="numeric" defaultValue={inicial.cep ?? ""} /></Field>
        <Field label="Inscrição estadual" htmlFor="inscricaoEstadual" dica="Mais de uma: separe por vírgula">
          <Input id="inscricaoEstadual" name="inscricaoEstadual" defaultValue={inicial.inscricaoEstadual ?? ""} />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="ieIsenta" defaultChecked={inicial.ieIsenta} /> IE isenta</label>
        <Field label="Inscrição municipal" htmlFor="inscricaoMunicipal"><Input id="inscricaoMunicipal" name="inscricaoMunicipal" defaultValue={inicial.inscricaoMunicipal ?? ""} /></Field>
        <Field label="Data da inscrição municipal" htmlFor="dataInscricaoMunicipal"><Input id="dataInscricaoMunicipal" name="dataInscricaoMunicipal" type="date" defaultValue={inicial.dataInscricaoMunicipal ?? ""} /></Field>
        <Field label="NIRE" htmlFor="nire"><Input id="nire" name="nire" defaultValue={inicial.nire ?? ""} /></Field>
        <Field label="CEI / CNO" htmlFor="ceiCno" dica="Obras e matrícula no INSS"><Input id="ceiCno" name="ceiCno" defaultValue={inicial.ceiCno ?? ""} maxLength={20} /></Field>
        <Field label="CPF do responsável legal" htmlFor="cpfResponsavel" erro={e.cpfResponsavel}><Input id="cpfResponsavel" name="cpfResponsavel" inputMode="numeric" defaultValue={inicial.cpfResponsavel ?? ""} /></Field>
        <Field label="Telefone(s)" htmlFor="telefones"><Input id="telefones" name="telefones" defaultValue={inicial.telefones ?? ""} /></Field>
        <Field label="Site" htmlFor="website"><Input id="website" name="website" defaultValue={inicial.website ?? ""} /></Field>
        <Field label="Data de abertura" htmlFor="dataAbertura"><Input id="dataAbertura" name="dataAbertura" type="date" defaultValue={inicial.dataAbertura ?? ""} /></Field>
        <Field label="Cliente desde" htmlFor="clienteDesde"><Input id="clienteDesde" name="clienteDesde" type="date" defaultValue={inicial.clienteDesde ?? ""} /></Field>
        <Field label="Cliente até" htmlFor="clienteAte"><Input id="clienteAte" name="clienteAte" type="date" defaultValue={inicial.clienteAte ?? ""} /></Field>
        {verHonorarios && (
          <Field label="Honorário mensal (R$)" htmlFor="honorario">
            <Input
              id="honorario"
              name="honorario"
              inputMode="decimal"
              defaultValue={inicial.honorarioCentavos != null ? (inicial.honorarioCentavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""}
            />
          </Field>
        )}
        <Field label="Tags" htmlFor="tags" dica="Separe por vírgula. Ex.: BPO Interno, Carteira Ana">
          <Input id="tags" name="tags" list="tags-existentes" defaultValue={(inicial.tags ?? []).join(", ")} />
          <datalist id="tags-existentes">
            {tagsDisponiveis.map((t) => <option key={t} value={t} />)}
          </datalist>
        </Field>
        <div className="md:col-span-4">
          <Field label="Observações internas" htmlFor="observacoes">
            <textarea id="observacoes" name="observacoes" rows={3} defaultValue={inicial.observacoes ?? ""} className="w-full rounded-md border border-border-input bg-surface px-3 py-2 text-sm" />
          </Field>
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Responsáveis por departamento</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {departamentos.map((d) => (
            <Field key={d.id} label={d.nome} htmlFor={`resp_${d.id}`} dica={d.responsavelPadraoId ? "Vazio = responsável padrão do departamento" : undefined}>
              <Select id={`resp_${d.id}`} name={`resp_${d.id}`} defaultValue={inicial.responsaveis[d.id] ?? ""}>
                <option value="">—</option>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </Select>
            </Field>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Obrigações desta empresa</h2>
        <p className="text-xs text-text-muted">Ao escolher o regime tributário, as obrigações padrão dele são marcadas. Você pode desmarcar ou incluir avulsas.</p>
        {obrigacoes.length === 0 ? (
          <p className="text-sm text-text-muted">Cadastre obrigações primeiro.</p>
        ) : (
          <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <legend className="sr-only">Obrigações</legend>
            {obrigacoes.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
                <input
                  type="checkbox"
                  className="interruptor"
                  name="obrigacoes"
                  value={o.id}
                  checked={marcadas.has(o.id)}
                  onChange={(ev) =>
                    setMarcadas((m) => {
                      const n = new Set(m);
                      if (ev.target.checked) n.add(o.id);
                      else n.delete(o.id);
                      return n;
                    })
                  }
                />{" "}
                {o.nome}
              </label>
            ))}
          </fieldset>
        )}
      </section>

      <div className="flex gap-3">
        <Button type="submit" variante="primary" carregando={salvando}>Salvar</Button>
        <Link href="/empresas" className={botaoClasses("ghost")}>Cancelar</Link>
      </div>
    </form>
  );
}

/** Busca razão social, endereço, CNAE etc. na base pública da Receita (BrasilAPI) e preenche o formulário. */
function ConsultaCnpj() {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pend, setPend] = useState(false);
  const preencher = (id: string, v?: string | null) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el && v && !el.value) el.value = v;
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variante="primary"
        carregando={pend}
        onClick={async () => {
          const doc = (document.getElementById("cnpjCpf") as HTMLInputElement | null)?.value ?? "";
          setPend(true);
          const r = await consultarCnpj(doc);
          setPend(false);
          if (!r.ok || !r.dados) return setMsg({ ok: false, t: r.msg ?? "Não encontrado." });
          const d = r.dados;
          for (const [id, v] of Object.entries(d)) preencher(id, v);
          setMsg({ ok: true, t: `Dados da Receita preenchidos nos campos vazios. Situação: ${r.situacao ?? "—"}.` });
        }}
      >
        <Search aria-hidden /> Buscar dados do CNPJ na Receita
      </Button>
      {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-success" : "text-danger"}`}>{msg.t}</span>}
    </div>
  );
}
