import { notFound } from "next/navigation";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos, listarRegimes } from "@/data/cadastros";
import { obterObrigacao } from "@/data/obrigacoes";
import { ObrigacaoForm } from "../form";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { botaoClasses } from "@/components/ui/button";

export default async function EditarObrigacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.obrigacoes >= 4);
  const { id } = await params;
  const [o, departamentos, regimes, grupos] = await Promise.all([obterObrigacao(s, Number(id)), listarDepartamentos(s), listarRegimes(s), db.select({ id: t.obrigacaoGrupos.id, nome: t.obrigacaoGrupos.nome }).from(t.obrigacaoGrupos).where(eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)).orderBy(t.obrigacaoGrupos.nome)]);
  if (!o) notFound();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">{o.nome}</h1>
        <Link href={`/empresas/relatorio?obrigacao=${o.id}`} className={botaoClasses("secondary", "sm")}>Empresas com esta obrigação</Link>
      </div>
      <ObrigacaoForm departamentos={departamentos} regimes={regimes} grupos={grupos} inicial={o} />
    </div>
  );
}
