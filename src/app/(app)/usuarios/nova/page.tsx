import { exigirPermissao } from "@/data/sessao";
import { opcoesRestricao } from "@/data/usuarios";
import { padraoPorTipo } from "@/lib/permissoes";
import { db, t } from "@/db";
import { eq } from "drizzle-orm";
import { UsuarioForm } from "../form";

export default async function NovoUsuarioPage() {
  const s = await exigirPermissao((p) => p.usuarios);
  const [opcoes, [cfg]] = await Promise.all([
    opcoesRestricao(s),
    db.select({ ini: t.configuracoes.expedienteInicio, fim: t.configuracoes.expedienteFim }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Novo usuário</h1>
      <UsuarioForm
        opcoes={opcoes}
        inicial={{ nome: "", login: "", papel: "colaborador", tipo: "analista", podeDispensar: "nao", ativo: true, perm: padraoPorTipo.analista, acessoInicio: null, acessoFim: null, expedientePadrao: cfg ? `${cfg.ini.slice(0, 5)}–${cfg.fim.slice(0, 5)}` : undefined }}
      />
    </div>
  );
}
