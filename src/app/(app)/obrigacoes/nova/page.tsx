import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos, listarRegimes } from "@/data/cadastros";
import { ObrigacaoForm } from "../form";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";

export default async function NovaObrigacaoPage() {
  const s = await exigirPermissao((p) => p.obrigacoes >= 4);
  const [departamentos, regimes, grupos] = await Promise.all([listarDepartamentos(s), listarRegimes(s), db.select({ id: t.obrigacaoGrupos.id, nome: t.obrigacaoGrupos.nome }).from(t.obrigacaoGrupos).where(eq(t.obrigacaoGrupos.escritorioId, s.escritorioId)).orderBy(t.obrigacaoGrupos.nome)]);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Nova obrigação</h1>
      <ObrigacaoForm
        departamentos={departamentos}
        regimes={regimes}
        grupos={grupos}
        inicial={{
          nome: "",
          mininome: "",
          tipo: "obrigacao",
          tempoPrevistoMin: 0,
          lembrarDiasAntes: 2,
          tipoDiasAntes: "uteis",
          diaNaoUtil: "antecipar",
          competenciaRef: "mes_anterior",
          sabadoUtil: false,
          exigirRobo: false,
          passivelMulta: false,
          alertaGuiaNaoLida: true,
          ativa: true,
          comentarioPadrao: null,
          prazos: Array.from({ length: 12 }, () => ({ tipo: "nao_tem", dia: null })),
          regimeIds: [],
        }}
      />
    </div>
  );
}
