import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos } from "@/data/cadastros";
import { limparCampos } from "@/lib/formularios";
import { EditorFormulario } from "./editor";

export const metadata = { title: "Formulários do portal" };

export default async function Formularios() {
  const s = await exigirPermissao((p) => p.solicitacoes >= 2);
  const [lista, deptos] = await Promise.all([
    db.select().from(t.solicitacaoFormularios).where(eq(t.solicitacaoFormularios.escritorioId, s.escritorioId)).orderBy(asc(t.solicitacaoFormularios.nome)),
    listarDepartamentos(s),
  ]);
  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <Link href="/solicitacoes" className="text-sm text-link hover:underline">‹ Solicitações</Link>
        <h1 className="text-lg font-semibold">Formulários de solicitação</h1>
        <p className="text-sm text-text-muted">O cliente escolhe o formulário em Nova solicitação no portal e preenche os campos; as respostas chegam organizadas na solicitação, para o setor escolhido.</p>
      </div>
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">Novo formulário</h2>
        <EditorFormulario departamentos={deptos} />
      </section>
      {lista.map((f) => (
        <details key={f.id} className="rounded-lg bg-surface p-5 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold">{f.nome} <span className="font-normal text-text-muted">· {limparCampos(f.campos).length} campo(s){f.ativo ? "" : " · inativo"}</span></summary>
          <div className="mt-3"><EditorFormulario f={{ ...f, campos: limparCampos(f.campos) }} departamentos={deptos} /></div>
        </details>
      ))}
    </div>
  );
}
