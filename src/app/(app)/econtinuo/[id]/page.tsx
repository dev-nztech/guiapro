import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { botaoClasses } from "@/components/ui/button";
import { categoriasTemplates, templatesDoEscritorio } from "@/lib/robo-documentos";
import { restaurarPadrao } from "../actions";
import { ConfigTemplateForm, TemplateForm } from "../forms";

export const metadata = { title: "e-Contínuo: template" };

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.configuracoes);
  const id = Number((await params).id);
  const [tpl] = id ? await templatesDoEscritorio(s.escritorioId, id) : [];
  if (!tpl) notFound();
  const regras = tpl.regras;
  const [cfg] = await db.select().from(t.roboTemplateConfig).where(and(eq(t.roboTemplateConfig.escritorioId, s.escritorioId), eq(t.roboTemplateConfig.templateId, id)));
  const rel = await db.select({ id: t.roboTemplateObrigacoes.obrigacaoId }).from(t.roboTemplateObrigacoes).where(and(eq(t.roboTemplateObrigacoes.escritorioId, s.escritorioId), eq(t.roboTemplateObrigacoes.templateId, id)));
  const obrigacoes = await db.select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome }).from(t.obrigacoes).where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), eq(t.obrigacoes.ativa, true))).orderBy(asc(t.obrigacoes.nome));
  const docs = await db.select({ n: t.roboDocumentos.id }).from(t.roboDocumentos).where(and(eq(t.roboDocumentos.escritorioId, s.escritorioId), eq(t.roboDocumentos.templateId, id))).limit(1000);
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
          emissores={regras.cnpjEmissor}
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
            clienteModo: cfg?.clienteModo ?? "automatico",
            clienteRotulo: cfg?.clienteRotulo ?? "",
            ignorarDocs: cfg?.ignorarDocs ?? "",
            conferirSempre: cfg?.conferirSempre ?? false,
          }}
        />
      </section>
      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="font-semibold">Como o robô reconhece este documento</h2>
        {tpl.sistema && (
          <div className="space-y-2 rounded-md bg-surface-alt/50 p-3 text-xs">
            <p>
              Template do sistema.{" "}
              {tpl.personalizado
                ? <strong>Personalizado pelo escritório: as regras abaixo substituem o padrão.</strong>
                : "Você pode redefinir as regras (à mão ou com \"Aprender com PDF\"); o padrão continua guardado."}
              {" "}Descrição, mini-nome e categoria do sistema não mudam: para outro nome, crie um template do escritório.
            </p>
            {tpl.personalizado && (
              <details>
                <summary className="cursor-pointer text-link">Ver o padrão do sistema (prioridade {tpl.prioridadePadrao})</summary>
                <div className="mt-2 grid gap-4 md:grid-cols-3"><Lista titulo="Contém todos" itens={tpl.regrasPadrao.todas} /><Lista titulo="Contém pelo menos um" itens={tpl.regrasPadrao.alguma} /><Lista titulo="Não contém" itens={tpl.regrasPadrao.nenhuma} /></div>
              </details>
            )}
            {(tpl.personalizado || !tpl.ativo) && (
              <form action={restaurarPadrao}><input type="hidden" name="id" value={tpl.id} /><button type="submit" className={botaoClasses("secondary", "sm")}>Restaurar padrão do sistema</button></form>
            )}
          </div>
        )}
        <TemplateForm key={`${tpl.personalizado}-${tpl.ativo}`} t={tpl} sistema={tpl.sistema} categorias={await categoriasTemplates(s.escritorioId)} />
      </section>
    </div>
  );
}
