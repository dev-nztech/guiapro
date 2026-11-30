import { and, asc, desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { botaoClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { AbasEcontinuo } from "../abas";
import { excluirCodigoCliente } from "../actions";
import { CodigoClienteForm } from "../forms";

export const metadata = { title: "e-Contínuo: códigos de clientes" };

export default async function CodigosClientes({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigirPermissao((p) => p.configuracoes);
  const q = (await searchParams).q?.trim().toLowerCase() ?? "";
  const empresas = await db.select({ id: t.empresas.id, nome: t.empresas.razaoSocial, doc: t.empresas.cnpjCpf }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.ativa, true))).orderBy(asc(t.empresas.razaoSocial));
  const todos = await db
    .select({ id: t.empresaCodigosDocumento.id, codigo: t.empresaCodigosDocumento.codigo, descricao: t.empresaCodigosDocumento.descricao, empresa: t.empresas.razaoSocial })
    .from(t.empresaCodigosDocumento)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaCodigosDocumento.empresaId))
    .where(eq(t.empresaCodigosDocumento.escritorioId, s.escritorioId))
    .orderBy(asc(t.empresas.razaoSocial), desc(t.empresaCodigosDocumento.id));
  const codigos = q ? todos.filter((c) => [c.codigo, c.descricao, c.empresa].some((v) => v?.toLowerCase().includes(q))) : todos;
  return (
    <div className="space-y-4">
      <AbasEcontinuo ativa="/econtinuo/codigos" />
      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Ligar um código a um cliente</h2>
          <p className="text-sm text-text-muted">Para documentos em que o cliente aparece por um código e não pelo CNPJ/CPF: número da instalação (conta de energia), RGI (conta de água), inscrição municipal… Funciona nos templates configurados com &quot;Código do cliente depois de um rótulo&quot;. Cada código pertence a um só cliente.</p>
        </div>
        <CodigoClienteForm empresas={empresas} />
      </section>
      <section className="rounded-lg bg-surface shadow-sm">
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-border p-4">
          <label className="flex min-w-64 flex-1 flex-col gap-1.5 text-xs font-semibold">Localizar<input name="q" type="search" defaultValue={q} placeholder="Código, descrição ou cliente" className={inputClasses} /></label>
          <button type="submit" className={botaoClasses("secondary")}>Filtrar</button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-alt text-left text-xs"><tr><th className="p-3">Cliente</th><th className="p-3">Código</th><th className="p-3">Descrição</th><th className="p-3"><span className="sr-only">Ações</span></th></tr></thead>
            <tbody className="divide-y divide-border">
              {codigos.map((c) => (
                <tr key={c.id}>
                  <td className="p-3">{c.empresa}</td>
                  <td className="p-3 font-mono">{c.codigo}</td>
                  <td className="p-3 text-text-muted">{c.descricao ?? "—"}</td>
                  <td className="p-3 text-right">
                    <form action={excluirCodigoCliente}><input type="hidden" name="id" value={c.id} /><button type="submit" className="text-xs text-danger hover:underline">Remover</button></form>
                  </td>
                </tr>
              ))}
              {!codigos.length && <tr><td colSpan={4} className="p-4 text-text-muted">{q ? "Nada encontrado." : "Nenhum código cadastrado."}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
