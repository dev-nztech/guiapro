import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, t } from "@/db";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { AvulsaForm } from "./form";

export default async function NovaAvulsaPage() {
  const s = await exigirPermissao((p) => p.obrigacoes >= 3);
  const [empresas, obrigacoes, usuarios] = await Promise.all([
    db
      .select({ id: t.empresas.id, nome: t.empresas.razaoSocial, codigo: t.empresas.codigoInterno })
      .from(t.empresas)
      .where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.ativa, true)))
      .orderBy(asc(t.empresas.razaoSocial)),
    db
      .select({ id: t.obrigacoes.id, nome: t.obrigacoes.nome })
      .from(t.obrigacoes)
      .where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), eq(t.obrigacoes.ativa, true)))
      .orderBy(asc(t.obrigacoes.nome)),
    listarUsuariosAtivos(s),
  ]);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/entregas" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Lista de entregas
      </Link>
      <h1 className="text-lg font-semibold">Demanda avulsa</h1>
      <p className="text-sm text-text-muted">
        Para uma entrega pontual, fora da geração mensal: uma retificação, uma obrigação eventual ou um mês que ficou de fora.
      </p>
      <AvulsaForm empresas={empresas} obrigacoes={obrigacoes} usuarios={usuarios} mesAtual={hojeIso().slice(0, 7)} />
    </div>
  );
}
