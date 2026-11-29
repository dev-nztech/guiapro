import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { FileText } from "lucide-react";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { listarEmpresasAtivas } from "@/data/processos";
import { candidatasDaGuia } from "@/lib/leitor-servico";
import { competencia, dataCurta, formatarDocumento } from "@/lib/formato";
import { BaixarTodas, BaixarUma, Descartar, EnviarPdfs, EscolherEmpresa, LerPasta } from "./forms";
import { ocrDisponivel } from "@/lib/ocr";

export const metadata = { title: "Leitor de guias" };
const reais = (c: number | null) => (c === null ? "—" : (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function LeitorGuiasPage() {
  const s = await exigirSessao();
  const leituras = await db
    .select({ l: t.leiturasGuia, empresa: t.empresas.razaoSocial })
    .from(t.leiturasGuia)
    .leftJoin(t.empresas, eq(t.empresas.id, t.leiturasGuia.empresaId))
    .where(and(eq(t.leiturasGuia.escritorioId, s.escritorioId), eq(t.leiturasGuia.status, "pendente")))
    .orderBy(desc(t.leiturasGuia.id))
    .limit(100);
  const [cfg] = await db.select({ envio: t.configuracoes.envioPadrao }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1);
  const padrao = cfg?.envio ?? "nao";
  const precisaEmpresa = leituras.some((x) => !x.l.empresaId);
  const [empresas, recentes] = await Promise.all([
    precisaEmpresa ? listarEmpresasAtivas(s) : Promise.resolve([]),
    db
      .select({ l: t.leiturasGuia, empresa: t.empresas.razaoSocial, obrigacao: t.obrigacoes.nome })
      .from(t.leiturasGuia)
      .leftJoin(t.empresas, eq(t.empresas.id, t.leiturasGuia.empresaId))
      .leftJoin(t.demandas, eq(t.demandas.id, t.leiturasGuia.demandaId))
      .leftJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
      .where(and(eq(t.leiturasGuia.escritorioId, s.escritorioId), ne(t.leiturasGuia.status, "pendente")))
      .orderBy(desc(t.leiturasGuia.id))
      .limit(30),
  ]);
  const candidatas = new Map<number, Awaited<ReturnType<typeof candidatasDaGuia>>>();
  for (const { l } of leituras) if (l.empresaId) candidatas.set(l.id, await candidatasDaGuia(s, l.empresaId, { tipo: l.tipoGuia, vencimento: l.vencimento, competencia: l.competencia }));
  const identificadas = leituras.filter((x) => x.l.demandaId).length;
  const ocr = await ocrDisponivel();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Leitor de guias</h1>
        <p className="text-sm text-text-muted">Envie os PDFs das guias (DAS, DARF, DAE, GPS, FGTS, ICMS, ISS). O sistema lê CNPJ, competência, vencimento e valor, encontra a demanda em aberto e dá a baixa com a guia anexada. PDF escaneado (imagem) é lido por OCR quando o servidor tem o OCR instalado.</p>
      </div>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <EnviarPdfs />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-text-muted">
          <span><strong>e-Contínuo:</strong> o agente do Windows envia os PDFs da pasta do sistema contábil; guias que ele não conseguir baixar sozinho aparecem aqui. <Link href="/econtinuo" className="text-link hover:underline">Configurar</Link>.</span>
          <span><strong>OCR para PDF escaneado:</strong> {ocr ? "instalado" : "não instalado neste servidor (no Docker vem com poppler e tesseract)"}</span>
          {process.env.ROBO_PASTA && <LerPasta />}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Aguardando baixa ({leituras.length})</h2>
          {leituras.length > 0 && <BaixarTodas n={identificadas} padrao={padrao} />}
        </div>
        {leituras.length === 0 && <p className="rounded-lg bg-surface p-5 text-sm text-text-muted shadow-sm">Nenhuma guia aguardando.</p>}
        {leituras.map(({ l, empresa }) => {
          const cands = candidatas.get(l.id) ?? [];
          return (
            <article key={l.id} className="space-y-2 rounded-lg bg-surface p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <a href={`/api/leitor-guias/${l.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-link hover:underline">
                  <FileText className="size-4" aria-hidden /> {l.nomeOriginal}
                </a>
                {l.tipoGuia && <span className="rounded-pill bg-surface-alt px-2 py-0.5 text-[11px] font-semibold">{l.tipoGuia}</span>}
                {l.origem === "robo" && <span className="rounded-pill bg-status-justificada-bg px-2 py-0.5 text-[11px] text-status-justificada-fg">robô</span>}
                <span className="text-xs text-text-muted">
                  {l.cnpj ? formatarDocumento(l.cnpj) : "sem CNPJ"} · competência {l.competencia ? competencia(l.competencia) : "—"} · vence {dataCurta(l.vencimento)} · {reais(l.valorCentavos)}
                </span>
                <span className="ml-auto"><Descartar id={l.id} /></span>
              </div>
              {l.observacao && <p className="text-xs text-warning">{l.observacao}</p>}
              {l.empresaId ? (
                <>
                  <p className="text-xs">Empresa: <Link href={`/empresas/${l.empresaId}`} className="font-semibold text-link hover:underline">{empresa}</Link></p>
                  {cands.length ? (
                    <BaixarUma
                      id={l.id}
                      escolhida={l.demandaId}
                      padrao={padrao}
                      demandas={cands.map((d) => ({ id: d.id, rotulo: `#${d.id} ${d.obrigacao} · ${competencia(d.competencia, d.competenciaRef)} · vence ${dataCurta(d.prazoLegal)}${d.pontos >= 4 ? " ✓" : ""}` }))}
                    />
                  ) : (
                    <p className="text-xs text-text-muted">Nenhuma demanda em aberto desta empresa que você possa baixar.</p>
                  )}
                </>
              ) : (
                <EscolherEmpresa id={l.id} empresas={empresas} />
              )}
            </article>
          );
        })}
      </section>

      {recentes.length > 0 && (
        <section className="rounded-lg bg-surface p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold">Tratadas recentemente</h2>
          <ul className="divide-y divide-border text-xs">
            {recentes.map(({ l, empresa, obrigacao }) => (
              <li key={l.id} className="flex flex-wrap gap-3 py-1.5">
                <span className="w-28 text-text-muted">{dataHora.format(l.createdAt)}</span>
                <span className="font-semibold">{l.status === "baixada" ? "Baixada" : "Descartada"}</span>
                <span>{l.nomeOriginal}</span>
                {l.status === "baixada" && l.demandaId && <Link href={`/entregas/${l.demandaId}`} className="text-link hover:underline">{obrigacao} · {empresa}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
