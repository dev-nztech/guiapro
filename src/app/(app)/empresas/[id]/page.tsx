import Link from "next/link";
import { notFound } from "next/navigation";
import { botaoClasses } from "@/components/ui/button";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos, listarRegimes, listarUsuariosAtivos } from "@/data/cadastros";
import { listarObrigacoesAtivas } from "@/data/obrigacoes";
import { listarArquivosEmpresa, listarContatos, listarTags, mapaRegimeObrigacoes, obterEmpresa } from "@/data/empresas";
import { ArquivosEmpresa } from "../arquivos";
import { Contatos } from "../contatos";
import { EmpresaForm } from "../form";
import { ExcluirDefinitivo, Replicar } from "./extras";
import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { listarEmpresasAtivas } from "@/data/processos";
import { nomesGruposEmpresa } from "@/data/grupos";
import { contarVinculosEmpresas } from "@/data/vinculos-empresa";
import { descreverVinculos } from "@/lib/vinculos-empresa";
import { ExcluirItem } from "@/components/exclusao";
import { TIPO_EMPRESA } from "@/lib/exclusao";
import { excluirEmpresas } from "../actions";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const rotuloEv: Record<string, string> = { criada: "Empresa cadastrada", alterada: "Cadastro alterado", obrigacoes: "Obrigações alteradas", responsaveis: "Responsáveis alterados", inativada: "Inativada", reativada: "Reativada", contato_incluido: "Contato incluído", contato_removido: "Contato removido", tags: "Tags" };
function detalheEv(acao: string, d: unknown): string {
  const o = (d ?? {}) as Record<string, unknown>;
  if (acao === "alterada") return ((o.campos as { campo: string; de: unknown; para: unknown }[]) ?? []).map((c) => `${c.campo}: ${c.de ?? "—"} → ${c.para ?? "—"}`).join(" · ");
  if (acao === "obrigacoes") return [((o.incluidas as string[]) ?? []).length ? `+ ${(o.incluidas as string[]).join(", ")}` : "", ((o.retiradas as string[]) ?? []).length ? `− ${(o.retiradas as string[]).join(", ")}` : ""].filter(Boolean).join(" · ");
  if (acao === "inativada") return String(o.motivo ?? "");
  if (acao === "responsaveis") return o.replicado_de ? "replicado de outra empresa" : "";
  if (acao === "contato_incluido" || acao === "contato_removido") return String(o.nome ?? "");
  return "";
}

export default async function EditarEmpresaPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  const { id } = await params;
  const [empresa, obrigacoes, departamentos, usuarios, regimes, contatos, regimeObrigacoes, tags, arquivos, grupos] = await Promise.all([
    obterEmpresa(s, Number(id)),
    listarObrigacoesAtivas(s),
    listarDepartamentos(s),
    listarUsuariosAtivos(s),
    listarRegimes(s),
    listarContatos(s, Number(id)),
    mapaRegimeObrigacoes(s),
    listarTags(s),
    listarArquivosEmpresa(s, Number(id)),
    nomesGruposEmpresa(s),
  ]);
  if (!empresa) notFound();
  const eventos = await db
    .select({ id: t.empresaEventos.id, acao: t.empresaEventos.acao, detalhe: t.empresaEventos.detalhe, createdAt: t.empresaEventos.createdAt, usuario: t.usuarios.nome })
    .from(t.empresaEventos)
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.empresaEventos.usuarioId))
    .where(eq(t.empresaEventos.empresaId, empresa.id))
    .orderBy(desc(t.empresaEventos.id))
    .limit(100);
  const motivosExclusao = s.perm.empresas >= 2 ? descreverVinculos((await contarVinculosEmpresas([empresa.id])).get(empresa.id) ?? {}) : [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{empresa.razaoSocial}</h1>
        {s.perm.processos >= 1 && (
          <div className="flex gap-2">
            <Link href={`/processos?q=${encodeURIComponent(empresa.razaoSocial)}&status=em_andamento&status=suspenso&status=concluido`} className={botaoClasses("secondary", "sm")}>Processos da empresa</Link>
            {s.perm.processos >= 2 && <Link href={`/processos/novo?empresa=${empresa.id}`} className={botaoClasses("secondary", "sm")}>Iniciar processo</Link>}
            {s.perm.solicitacoes >= 1 && <Link href={`/solicitacoes/nova?empresa=${empresa.id}`} className={botaoClasses("secondary", "sm")}>Nova solicitação</Link>}
          </div>
        )}
      </div>
      {s.perm.empresas < 2 && <p className="rounded-lg bg-status-pendente-bg p-3 text-sm text-status-pendente-fg">Somente leitura: seu usuário pode ver, mas não alterar o cadastro.</p>}
      <fieldset disabled={s.perm.empresas < 2} className="contents space-y-4">
      <EmpresaForm inicial={empresa} obrigacoes={obrigacoes} departamentos={departamentos} usuarios={usuarios} regimes={regimes} regimeObrigacoes={regimeObrigacoes}
        tagsDisponiveis={tags.map((x) => x.nome)}
        verHonorarios={s.perm.verHonorarios} grupos={grupos} />
      <Contatos empresaId={empresa.id} contatos={contatos} departamentos={departamentos} />
      </fieldset>
      <ArquivosEmpresa empresaId={empresa.id} arquivos={arquivos} departamentos={departamentos} podeEditar={s.perm.empresas >= 2} />
      {s.perm.empresas >= 2 && (
        <details className="rounded-lg bg-surface p-5 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold">Replicar marcações para outras empresas</summary>
          <div className="mt-3"><Replicar origem={empresa.id} empresas={(await listarEmpresasAtivas(s)).map((e) => ({ id: e.id, nome: e.nome }))} /></div>
        </details>
      )}
      <details className="rounded-lg bg-surface p-5 shadow-sm">
        <summary className="cursor-pointer text-sm font-semibold">Histórico do cadastro e das obrigações ({eventos.length})</summary>
        <ul className="mt-3 divide-y divide-border text-xs">
          {eventos.length === 0 && <li className="py-2 text-text-muted">Sem alterações registradas.</li>}
          {eventos.map((ev) => (
            <li key={ev.id} className="flex flex-wrap gap-2 py-1.5">
              <span className="w-28 text-text-muted">{dataHora.format(ev.createdAt)}</span>
              <span className="font-semibold">{rotuloEv[ev.acao] ?? ev.acao}</span>
              <span className="text-text-muted">{ev.usuario ?? "Sistema"}</span>
              <span className="w-full pl-28">{detalheEv(ev.acao, ev.detalhe)}</span>
            </li>
          ))}
        </ul>
      </details>
      {s.perm.empresas >= 2 && (
        <details className="rounded-lg border border-danger/40 bg-surface p-5 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold text-danger">Excluir empresa</summary>
          <div className="mt-3"><ExcluirItem acao={excluirEmpresas} tipo={TIPO_EMPRESA} id={empresa.id} nome={empresa.razaoSocial} motivos={motivosExclusao} saemJunto="Saem junto: contatos, tags, obrigações marcadas, responsáveis e o histórico do cadastro." /></div>
        </details>
      )}
      {!empresa.ativa && s.perm.empresas >= 2 && s.perm.configuracoes && (
        <details className="rounded-lg border border-danger/40 bg-surface p-5 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold text-danger">Excluir definitivamente</summary>
          <p className="my-2 text-sm text-text-muted">Apaga a empresa e tudo dela: demandas, guias e arquivos, processos, solicitações, contatos. Não tem volta; para só parar de gerar demandas, deixe inativa.</p>
          <ExcluirDefinitivo id={empresa.id} />
        </details>
      )}
    </div>
  );
}
