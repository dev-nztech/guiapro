import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { CustosForm } from "./form";

export default async function ColaboradoresAplaPage() {
  const s = await exigirPermissao((p) => p.verHonorarios && p.relatorios);
  const usuarios = await db
    .select({ id: t.usuarios.id, nome: t.usuarios.nome, custo: t.usuarios.custoMensalCentavos, minutos: t.usuarios.minutosUteisDia })
    .from(t.usuarios)
    .where(and(eq(t.usuarios.escritorioId, s.escritorioId), eq(t.usuarios.ativo, true)))
    .orderBy(asc(t.usuarios.nome));
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/apla" className="inline-flex items-center gap-1 text-sm text-link hover:underline"><ArrowLeft className="size-4" aria-hidden /> Método APLA</Link>
      <h1 className="text-lg font-semibold">Custo e tempo útil dos colaboradores</h1>
      <p className="text-sm text-text-muted">
        Custo mensal total (salário, encargos e benefícios) e quantos minutos por dia a pessoa dedica às entregas. O tempo de cada tarefa vem do campo
        &quot;tempo previsto&quot; da obrigação (ou do vínculo com a empresa).
      </p>
      <CustosForm usuarios={usuarios} />
    </div>
  );
}
