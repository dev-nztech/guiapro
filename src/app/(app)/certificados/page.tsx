import Link from "next/link";
import { Download, FileKey2 } from "lucide-react";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { filtrosCert, listarCertificados } from "@/data/certificados";
import { listarEmpresasAtivas } from "@/data/processos";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { dataCurta, formatarDocumento } from "@/lib/formato";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import type { SituacaoCert } from "@/lib/certificados";
import { AcaoCert, CertificadoForm, EnviarAvisos, NovoCertificado, RelatorioCertForm } from "./forms";

export const metadata = { title: "Certificados digitais" };

const rotulo: Record<SituacaoCert, string> = { vencido: "Vencido", critico: "Vence logo", atencao: "A vencer", ok: "Em dia", renovado: "Renovado" };
const cor: Record<SituacaoCert, string> = {
  vencido: "bg-status-atrasada-bg text-status-atrasada-fg",
  critico: "bg-status-atrasada-bg text-status-atrasada-fg",
  atencao: "bg-status-pendente-bg text-status-pendente-fg",
  ok: "bg-status-entregue-bg text-status-entregue-fg",
  renovado: "bg-status-dispensada-bg text-status-dispensada-fg",
};

export default async function CertificadosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  const sp = await searchParams;
  const f = filtrosCert(sp);
  const pode = s.perm.empresas >= 2;
  const podeCofre = s.papel === "admin" || s.perm.configuracoes;
  const [rel] = s.perm.configuracoes ? await db.select({ ativo: t.configuracoes.certRelatorioAdmin, dias: t.configuracoes.certRelatorioDias, enviadoEm: t.configuracoes.certRelatorioEnviadoEm }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1) : [];
  const [{ linhas, contagem, limites }, empresas, usuarios] = await Promise.all([listarCertificados(s, f), listarEmpresasAtivas(s), listarUsuariosAtivos(s)]);
  const qs = new URLSearchParams(Object.entries({ situacao: f.situacao ?? "", empresa: f.empresaId ? String(f.empresaId) : "", q: f.busca ?? "" }).filter(([, v]) => v)).toString();
  const chip = (sit: string, txt: string, n?: number) => (
    <Link
      href={`/certificados${sit ? `?situacao=${sit}` : ""}`}
      className={`rounded-pill px-3 py-1 text-xs ${f.situacao === sit || (!f.situacao && !sit) ? "bg-accent text-on-accent" : "bg-surface text-text shadow-sm hover:bg-surface-hover"}`}
    >
      {txt}{n !== undefined ? ` (${n})` : ""}
    </Link>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Certificados digitais</h1>
          <p className="text-sm text-text-muted">Avisos por e-mail quando faltam {limites.join(", ")} dias para vencer e no dia seguinte ao vencimento (prazos em Configurações).</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.perm.configuracoes && <EnviarAvisos />}
          <a href={`/api/export/certificados${qs ? `?${qs}` : ""}`} className={botaoClasses("secondary", "sm")}><Download className="size-4" aria-hidden /> Exportar CSV</a>
        </div>
      </div>

      <nav aria-label="Situação" className="flex flex-wrap gap-2">
        {chip("", "Ativos", contagem.vencido + contagem.critico + contagem.atencao + contagem.ok)}
        {chip("vencido", "Vencidos", contagem.vencido)}
        {chip("a_vencer", `Vencem em até ${Math.max(...limites)} dias`, contagem.critico + contagem.atencao)}
        {chip("ok", "Em dia", contagem.ok)}
        {chip("renovado", "Renovados", contagem.renovado)}
      </nav>

      <form className="flex flex-wrap items-end gap-3 text-sm">
        {f.situacao && <input type="hidden" name="situacao" value={f.situacao} />}
        <label className="flex flex-col gap-1.5 text-xs font-semibold">Empresa
          <select name="empresa" defaultValue={f.empresaId ?? ""} className={`${inputClasses} w-64`}>
            <option value="">Todas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold">Busca
          <input name="q" defaultValue={f.busca ?? ""} placeholder="Titular, empresa ou documento" className={`${inputClasses} w-64`} />
        </label>
        <button className={botaoClasses("secondary", "md")}>Filtrar</button>
      </form>

      {pode && (
        <details className="group rounded-lg bg-surface shadow-sm">
          <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold marker:hidden">
            <span className="inline-flex items-center gap-2"><span className="text-accent transition-transform group-open:rotate-90" aria-hidden>›</span> Cadastrar certificado</span>
          </summary>
          <div className="border-t border-border px-5 py-5"><NovoCertificado empresas={empresas} usuarios={usuarios} /></div>
        </details>
      )}

      {rel && (
        <details className="group rounded-lg bg-surface shadow-sm">
          <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold marker:hidden">
            <span className="inline-flex items-center gap-2"><span className="text-accent transition-transform group-open:rotate-90" aria-hidden>›</span> Relatório diário aos administradores</span>
            <span className="ml-3 text-xs font-normal text-text-muted">{rel.ativo ? `ativo · vencidos e vencendo em até ${rel.dias} dia(s)${rel.enviadoEm ? ` · último envio ${dataCurta(rel.enviadoEm)}` : ""}` : "desativado"}</span>
          </summary>
          <div className="space-y-3 border-t border-border px-5 py-5">
            <p className="text-sm text-text-muted">Um e-mail por dia para todos os administradores ativos (no e-mail do login), com os certificados vencidos e os que vencem dentro do prazo abaixo. Se não houver nenhum, nada é enviado.</p>
            <RelatorioCertForm ativo={rel.ativo} dias={rel.dias} />
          </div>
        </details>
      )}

      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-3 py-2 font-semibold">Situação</th>
              <th className="px-3 py-2 font-semibold">Titular</th>
              <th className="px-3 py-2 font-semibold">Empresa</th>
              <th className="px-3 py-2 font-semibold">Tipo</th>
              <th className="px-3 py-2 font-semibold">Vence em</th>
              <th className="px-3 py-2 font-semibold">Responsável</th>
              <th className="px-3 py-2 font-semibold">Último aviso</th>
            </tr>
          </thead>
          <tbody>
            {linhas.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-text-muted">Nenhum certificado {f.situacao || f.busca || f.empresaId ? "com esses filtros" : "cadastrado ainda"}.</td></tr>}
            {linhas.map((c) => (
              <tr key={c.id} className="border-b border-border align-top last:border-0">
                <td className="px-3 py-2"><span className={`rounded-pill px-2 py-0.5 text-[11px] font-semibold ${cor[c.situacao]}`}>{rotulo[c.situacao]}</span></td>
                <td className="px-3 py-2">
                  <details>
                    <summary className="cursor-pointer font-semibold">
                      {c.titular}
                      {c.temArquivo && <FileKey2 className="ml-1.5 inline size-3.5 text-accent" aria-label={c.arquivoTipo === "pfx" ? "arquivo .pfx guardado" : "arquivo guardado"} />}
                    </summary>
                    <div className="mt-2 space-y-2 text-xs">
                      <div className="text-text-muted">{c.documento ? formatarDocumento(c.documento) : "sem documento"}{c.emissora ? ` · ${c.emissora}` : ""}{c.numeroSerie ? ` · série ${c.numeroSerie}` : ""}{c.validoDe ? ` · desde ${dataCurta(c.validoDe)}` : ""}</div>
                      {c.observacoes && <p className="whitespace-pre-wrap">{c.observacoes}</p>}
                      {pode && (
                        <>
                          <div className="rounded-lg bg-surface p-4 shadow-sm"><CertificadoForm c={c} empresas={empresas} usuarios={usuarios} cofre={{ pode: podeCofre, temArquivo: c.temArquivo, temSenha: c.temSenha, arquivoNome: c.arquivoNome, arquivoTipo: c.arquivoTipo }} /></div>
                          <div className="flex flex-wrap gap-2">
                            {c.renovado ? <AcaoCert id={c.id} acao="reativar" rotulo="Voltar para os alertas" /> : <AcaoCert id={c.id} acao="renovado" rotulo="Marcar como renovado" />}
                            <AcaoCert id={c.id} acao="excluir" rotulo="Excluir" perigo />
                          </div>
                        </>
                      )}
                    </div>
                  </details>
                </td>
                <td className="px-3 py-2">{c.empresaId ? <Link href={`/empresas/${c.empresaId}`} className="text-link hover:underline">{c.empresa}</Link> : <span className="text-text-muted">—</span>}</td>
                <td className="px-3 py-2">{c.tipo}</td>
                <td className="px-3 py-2 tabular-nums">
                  {dataCurta(c.validoAte)}
                  <div className="text-xs text-text-muted">{c.renovado ? "" : c.dias < 0 ? `venceu há ${-c.dias} dia(s)` : c.dias === 0 ? "vence hoje" : `faltam ${c.dias} dia(s)`}</div>
                </td>
                <td className="px-3 py-2">{c.responsavel ?? <span className="text-text-muted">—</span>}</td>
                <td className="px-3 py-2 text-xs">{c.ultimoAvisoEm ? `${dataCurta(c.ultimoAvisoEm)} (${c.ultimoAvisoDias === 0 ? "vencido" : `${c.ultimoAvisoDias} dias`})` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
