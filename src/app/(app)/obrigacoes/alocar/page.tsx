import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { listarRegimes } from "@/data/cadastros";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { AlocarForm } from "./form";

type SP = Promise<{ o?: string; regime?: string; tag?: string; q?: string }>;

export default async function AlocarPage({ searchParams }: { searchParams: SP }) {
  const s = await exigirPermissao((p) => p.obrigacoes >= 2);
  const { o = "", regime = "", tag = "", q = "" } = await searchParams;
  const [obrigacoes, regimes, tags] = await Promise.all([
    db
      .select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome, tipo: t.obrigacoes.tipo })
      .from(t.obrigacoes)
      .where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), eq(t.obrigacoes.ativa, true)))
      .orderBy(asc(t.obrigacoes.nome)),
    listarRegimes(s),
    db.select({ id: t.tags.id, nome: t.tags.nome }).from(t.tags).where(eq(t.tags.escritorioId, s.escritorioId)).orderBy(asc(t.tags.nome)),
  ]);
  const obrigacaoId = Number(o) || 0;

  const tarefa = obrigacoes.find((x) => x.id === obrigacaoId)?.tipo === "tarefa_agendada";
  let empresas: { id: number; nome: string; codigo: number | null; regime: string | null; vinculada: boolean; dataUnica: string | null }[] = [];
  if (obrigacaoId) {
    const linhas = await db
      .selectDistinct({
        id: t.empresas.id,
        nome: t.empresas.razaoSocial,
        codigo: t.empresas.codigoInterno,
        regime: t.regimesTributarios.nome,
        vinculo: t.empresaObrigacoes.obrigacaoId,
        dataUnica: t.empresaObrigacoes.dataUnica,
      })
      .from(t.empresas)
      .leftJoin(t.regimesTributarios, eq(t.regimesTributarios.id, t.empresas.regimeId))
      .leftJoin(t.empresaObrigacoes, and(eq(t.empresaObrigacoes.empresaId, t.empresas.id), eq(t.empresaObrigacoes.obrigacaoId, obrigacaoId)))
      .leftJoin(t.empresaTags, eq(t.empresaTags.empresaId, t.empresas.id))
      .where(
        and(
          eq(t.empresas.escritorioId, s.escritorioId),
          eq(t.empresas.ativa, true),
          Number(regime) ? eq(t.empresas.regimeId, Number(regime)) : undefined,
          Number(tag) ? eq(t.empresaTags.tagId, Number(tag)) : undefined,
        ),
      )
      .orderBy(asc(t.empresas.razaoSocial));
    const termo = q.trim().toLowerCase();
    empresas = linhas
      .filter((l) => !termo || l.nome.toLowerCase().includes(termo) || String(l.codigo ?? "").includes(termo))
      .map((l) => ({ id: l.id, nome: l.nome, codigo: l.codigo, regime: l.regime, vinculada: l.vinculo != null, dataUnica: l.dataUnica }));
  }

  return (
    <div className="space-y-4">
      <Link href="/obrigacoes" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Obrigações
      </Link>
      <h1 className="text-lg font-semibold">Alocar obrigação em empresas</h1>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm">
        <label className="flex min-w-64 flex-col gap-1 text-xs font-semibold">
          Obrigação
          <select name="o" defaultValue={o} className={inputClasses} required>
            <option value="" disabled>Escolha…</option>
            {obrigacoes.map((x) => (
              <option key={x.id} value={x.id}>{x.nome}{x.tipo === "tarefa_agendada" ? " (tarefa agendada)" : ""}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Regime
          <select name="regime" defaultValue={regime} className={inputClasses}>
            <option value="">Todos</option>
            {regimes.map((r) => (
              <option key={r.id} value={r.id}>{r.nome}</option>
            ))}
          </select>
        </label>
        {tags.length > 0 && (
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Tag
            <select name="tag" defaultValue={tag} className={inputClasses}>
              <option value="">Todas</option>
              {tags.map((x) => (
                <option key={x.id} value={x.id}>{x.nome}</option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Empresa
          <input name="q" type="search" defaultValue={q} placeholder="Nome ou código" className={inputClasses} />
        </label>
        <button className={botaoClasses("primary")}>Listar empresas</button>
      </form>
      {obrigacaoId > 0 && <AlocarForm key={`${o}-${regime}-${tag}-${q}`} obrigacaoId={obrigacaoId} empresas={empresas} tarefa={tarefa} />}
    </div>
  );
}
