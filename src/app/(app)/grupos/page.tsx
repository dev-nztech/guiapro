import { eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { GRUPO_PADRAO, listarGruposEmpresa } from "@/data/grupos";
import { GruposObrigacoes } from "../obrigacoes/grupos";
import { GruposEmpresa } from "./grupos-empresa";

export default async function GruposPage() {
  const s = await exigirPermissao((p) => p.empresas >= 2 || p.obrigacoes >= 4);
  const podeEmpresas = s.perm.empresas >= 2;
  const podeObrigacoes = s.perm.obrigacoes >= 4;
  const [gruposEmpresa, gruposObrigacao] = await Promise.all([
    podeEmpresas ? listarGruposEmpresa(s) : [],
    podeObrigacoes
      ? db
          .select({ id: t.obrigacaoGrupos.id, nome: t.obrigacaoGrupos.nome, n: sql<number>`(SELECT COUNT(*) FROM obrigacoes o WHERE o.grupo_id = ${t.obrigacaoGrupos.id})` })
          .from(t.obrigacaoGrupos)
          .where(eq(t.obrigacaoGrupos.escritorioId, s.escritorioId))
          .orderBy(t.obrigacaoGrupos.nome)
      : [],
  ]);
  return (
    <div className="max-w-4xl space-y-4">
      <h1 className="text-lg font-semibold">Grupos</h1>
      {podeEmpresas && (
        <section id="empresas" className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <div>
            <h2 className="text-sm font-semibold">Grupos de empresas</h2>
            <p className="text-xs text-text-muted">
              Só os grupos cadastrados aqui aparecem no cadastro da empresa. Servem para filtrar empresas e relatórios e para limitar o que cada usuário vê.
              Renomear um grupo atualiza as empresas dele; para excluir, o grupo precisa estar vazio.
            </p>
          </div>
          <GruposEmpresa grupos={gruposEmpresa} padrao={GRUPO_PADRAO} />
        </section>
      )}
      {podeObrigacoes && (
        <section id="obrigacoes" className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <div>
            <h2 className="text-sm font-semibold">Grupos de obrigações</h2>
            <p className="text-xs text-text-muted">Escolhidos no cadastro da obrigação; servem para filtrar a lista de entregas e de obrigações. Excluir um grupo deixa as obrigações dele sem grupo.</p>
          </div>
          <GruposObrigacoes grupos={gruposObrigacao.map((g) => ({ ...g, n: Number(g.n) }))} />
        </section>
      )}
    </div>
  );
}
