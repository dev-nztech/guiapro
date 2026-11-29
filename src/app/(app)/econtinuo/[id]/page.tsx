import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { limparRegras } from "@/lib/robo-templates";
import { ConfigTemplateForm, TemplateForm } from "../forms";

export const metadata = { title: "e-Contínuo: template" };

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.configuracoes);
  const id = Number((await params).id);
  const [tpl] = await db.select().from(t.roboTemplates).where(and(eq(t.roboTemplates.id, id), or(isNull(t.roboTemplates.escritorioId), eq(t.roboTemplates.escritorioId, s.escritorioId))));
  if (!tpl) notFound();
  const regras = limparRegras(tpl.regras);
  const [cfg] = await db.select().from(t.roboTemplateConfig).where(and(eq(t.roboTemplateConfig.escritorioId, s.escritorioId), eq(t.roboTemplateConfig.templateId, id)));
  const rel = await db.select({ id: t.roboTemplateObrigacoes.obrigacaoId }).from(t.roboTemplateObrigacoes).where(and(eq(t.roboTemplateObrigacoes.escritorioId, s.escritorioId), eq(t.roboTemplateObrigacoes.templateId, id)));
  const obrigacoes = await db.select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome }).from(t.obrigacoes).where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), eq(t.obrigacoes.ativa, true))).orderBy(asc(t.obrigacoes.nome));
  const docs = await db.select({ n: t.roboDocumentos.id }).from(t.roboDocumentos).where(and(eq(t.roboDocumentos.escritorioId, s.escritorioId), eq(t.roboDocumentos.templateId, id))).limit(1000);
  const proprio = tpl.escritorioId === s.escritorioId;
  const Lista = ({ titulo, itens }: { titulo: string; itens: string[] }) => (
    <div><p className="text-xs font-semibold">{titulo}</p>{itens.length ? <ul className="mt-1 flex flex-wrap gap-1">{itens.map((i) => <li key={i} className="rounded-pill bg-surface-alt px-2 py-0.5 font-mono text-xs">{i}</li>)}</ul> : <p className="text-xs text-text-muted">—</p>}</div>
  );
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <Link href="/econtinuo" className="text-sm text-link hover:underline">‹ e-Contínuo</Link>
        <h1 className="text-lg font-semibold">Obrigação correspondente à automação</h1>
        <p className="text-sm"><span className="font-semibold text-danger">{tpl.descricao}</span> <span className="text-text-muted">· {tpl.categoria} · mini-nome {tpl.mininome} · {docs.length} documento(s) recebido(s)</span></p>
      </div>
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <ConfigTemplateForm
          templateId={id}
          mininomePadrao={tpl.mininome}
          obrigacoes={obrigacoes}
          inicial={{
            copiaLocal: cfg?.copiaLocal ?? true,
            enviaEmail: cfg?.enviaEmail ?? false,
            mininome: cfg?.mininome ?? "",
            caminhoLocal: cfg?.caminhoLocal ?? "",
            aoReenviar: cfg?.aoReenviar ?? "ignora",
            semDemanda: cfg?.semDemanda ?? "ignora",
            anteciparVencimento: cfg?.anteciparVencimento ?? false,
            mensagemAntecipado: cfg?.mensagemAntecipado ?? "",
            obrigacoes: rel.map((r) => r.id),
          }}
        />
      </section>
      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="font-semibold">Como o robô reconhece este documento</h2>
        {proprio ? <TemplateForm t={{ ...tpl, regras }} /> : (
          <>
            <div className="grid gap-4 md:grid-cols-3"><Lista titulo="Contém todos" itens={regras.todas} /><Lista titulo="Contém pelo menos um" itens={regras.alguma} /><Lista titulo="Não contém" itens={regras.nenhuma} /></div>
            <p className="text-xs text-text-muted">Template padrão do sistema (prioridade {tpl.prioridade}). Para um layout específico do seu sistema contábil, crie um template do escritório com prioridade maior.</p>
          </>
        )}
      </section>
    </div>
  );
}
