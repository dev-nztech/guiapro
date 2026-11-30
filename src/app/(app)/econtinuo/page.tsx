import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { templatesDoEscritorio } from "@/lib/robo-documentos";
import { exigirPermissao } from "@/data/sessao";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { Paginacao } from "@/components/ui/paginacao";
import { AbasEcontinuo } from "./abas";
import { TestarDocumento } from "./forms";

export const metadata = { title: "e-Contínuo: configurar obrigações" };
const REENVIO: Record<string, string> = { ignora: "Ignora", reprocessa_mantem: "Rep. mantém", reprocessa_substitui: "Rep. substitui" };
const POR_PAGINA = 25;

export default async function Econtinuo({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigirPermissao((p) => p.configuracoes);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const cat = sp.cat ?? "";
  const sit = sp.sit ?? "";
  const pagina = Math.max(1, Number(sp.p) || 1);

  const tpls = (await templatesDoEscritorio(s.escritorioId)).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.descricao.localeCompare(b.descricao, "pt-BR"));
  const cfgs = await db.select().from(t.roboTemplateConfig).where(eq(t.roboTemplateConfig.escritorioId, s.escritorioId));
  const rel = await db
    .select({ templateId: t.roboTemplateObrigacoes.templateId, nome: t.obrigacoes.nome })
    .from(t.roboTemplateObrigacoes)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.roboTemplateObrigacoes.obrigacaoId))
    .where(eq(t.roboTemplateObrigacoes.escritorioId, s.escritorioId));
  const obrigDe = (id: number) => rel.filter((r) => r.templateId === id).map((r) => r.nome);
  const categorias = [...new Set(tpls.map((x) => x.categoria))].sort();

  const filtrados = tpls.filter((x) => {
    if (cat && x.categoria !== cat) return false;
    const n = obrigDe(x.id).length;
    if (sit === "configurados" && !n) return false;
    if (sit === "sem_uso" && n) return false;
    if (sit === "proprios" && x.escritorioId === null) return false;
    if (q && ![x.descricao, x.mininome, ...obrigDe(x.id)].some((v) => v.toLowerCase().includes(q))) return false;
    return true;
  });
  const pag = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const href = (p: number) => `/econtinuo?${new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { cat } : {}), ...(sit ? { sit } : {}), p: String(p) })}`;
  const configurados = tpls.filter((x) => obrigDe(x.id).length).length;

  return (
    <div className="space-y-4">
      <AbasEcontinuo ativa="/econtinuo" />
      <p className="max-w-4xl text-sm text-text-muted">
        O agente instalado no Windows vigia uma pasta e manda cada PDF para cá. O documento é reconhecido por um <strong>template</strong>; o template diz a qual obrigação ele corresponde e o que fazer: dar baixa na demanda, enviar ao cliente, salvar cópia organizada. Templates sem obrigação ficam como <em>Indefinida/Sem uso</em> e o documento é só registrado.
      </p>
      <section className="rounded-lg bg-surface p-4 shadow-sm"><TestarDocumento /></section>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm">
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs font-semibold">Localizar<input name="q" type="search" defaultValue={sp.q} placeholder="Descrição, mini-nome ou obrigação" className={inputClasses} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Categoria
          <select name="cat" defaultValue={cat} className={inputClasses}><option value="">Todas</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Situação
          <select name="sit" defaultValue={sit} className={inputClasses}><option value="">Todos</option><option value="configurados">Com obrigação</option><option value="sem_uso">Indefinida/Sem uso</option><option value="proprios">Criados pelo escritório</option></select>
        </label>
        <button type="submit" className={botaoClasses("primary")}>Filtrar</button>
        <Link href="/econtinuo/novo" className={botaoClasses("secondary")}>Novo template</Link>
      </form>
      <p className="text-sm text-text-muted">{filtrados.length} template(s) · {configurados} com obrigação correspondente</p>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-surface-alt text-left text-xs">
            <tr><th className="p-3">Descrição do documento</th><th className="p-3">Obrigação correspondente</th><th className="p-3">Envia e-mail?</th><th className="p-3">Cópia local?</th><th className="p-3">Ao reenviar</th><th className="p-3">Sem demanda</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pag.map((x) => {
              const c = cfgs.find((y) => y.templateId === x.id);
              const obs = obrigDe(x.id);
              return (
                <tr key={x.id}>
                  <td className="p-3">
                    <Link href={`/econtinuo/${x.id}`} className="text-link hover:underline">[{x.categoria}] {x.descricao}</Link>
                    {x.escritorioId !== null && <span className="ml-2 rounded-pill bg-surface-alt px-2 py-0.5 text-[11px]">do escritório</span>}
                    {x.personalizado && <span className="ml-2 rounded-pill bg-surface-alt px-2 py-0.5 text-[11px]">personalizado</span>}
                    {!x.ativo && <span className="ml-2 text-[11px] text-text-muted">(inativo)</span>}
                  </td>
                  <td className="p-3">{obs.length ? obs.map((o) => <div key={o}>{o}</div>) : <Link href={`/econtinuo/${x.id}`} className="text-danger hover:underline">Indefinida/Sem uso</Link>}</td>
                  <td className="p-3">{c?.enviaEmail ? "Sim" : "Não"}</td>
                  <td className="p-3">{c?.copiaLocal === false ? "Não" : "Sim"}</td>
                  <td className="p-3">{obs.length ? REENVIO[c?.aoReenviar ?? "ignora"] : "Ignora"}</td>
                  <td className="p-3">{obs.length && c?.semDemanda === "cria" ? "Cria" : "Ignora"}</td>
                </tr>
              );
            })}
            {!pag.length && <tr><td colSpan={6} className="p-4 text-text-muted">Nenhum template com esses filtros.</td></tr>}
          </tbody>
        </table>
      </div>
      <Paginacao total={filtrados.length} pagina={pagina} porPagina={POR_PAGINA} href={href} />
    </div>
  );
}
