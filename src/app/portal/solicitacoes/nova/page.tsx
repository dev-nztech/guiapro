import { and, asc, eq } from "drizzle-orm";
import { limparCampos } from "@/lib/formularios";
import { db, t } from "@/db";
import { exigirSessaoPortal } from "@/data/portal";
import { NovaSolicitacaoPortalForm } from "./form";

export default async function NovaSolicitacaoPortal() {
  const s = await exigirSessaoPortal();
  const [deptos, forms] = await Promise.all([
    db.select({ id: t.departamentos.id, nome: t.departamentos.nome }).from(t.departamentos).where(eq(t.departamentos.escritorioId, s.escritorioId)).orderBy(asc(t.departamentos.nome)),
    db.select().from(t.solicitacaoFormularios).where(and(eq(t.solicitacaoFormularios.escritorioId, s.escritorioId), eq(t.solicitacaoFormularios.ativo, true))).orderBy(asc(t.solicitacaoFormularios.nome)),
  ]);
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-lg font-semibold">Nova solicitação</h1>
      <NovaSolicitacaoPortalForm departamentos={deptos} formularios={forms.map((f) => ({ id: f.id, nome: f.nome, descricao: f.descricao, campos: limparCampos(f.campos) }))} />
    </div>
  );
}
