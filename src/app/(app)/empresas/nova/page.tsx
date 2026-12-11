import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos, listarRegimes, listarUsuariosAtivos } from "@/data/cadastros";
import { listarObrigacoesAtivas } from "@/data/obrigacoes";
import { listarTags, mapaRegimeObrigacoes } from "@/data/empresas";
import { EmpresaForm } from "../form";
import { nomesGruposEmpresa } from "@/data/grupos";

export default async function NovaEmpresaPage() {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const [obrigacoes, departamentos, usuarios, regimes, regimeObrigacoes, tags, grupos] = await Promise.all([
    listarObrigacoesAtivas(s),
    listarDepartamentos(s),
    listarUsuariosAtivos(s),
    listarRegimes(s),
    mapaRegimeObrigacoes(s),
    listarTags(s),
    nomesGruposEmpresa(s),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Nova empresa</h1>
      <EmpresaForm
        obrigacoes={obrigacoes}
        departamentos={departamentos}
        usuarios={usuarios}
        regimes={regimes}
        regimeObrigacoes={regimeObrigacoes}
        tagsDisponiveis={tags.map((x) => x.nome)}
        verHonorarios={s.perm.verHonorarios}
        grupos={grupos}
        inicial={{
          cnpjCpf: "",
          razaoSocial: "",
          nomeFantasia: "",
          codigoInterno: null,
          cidade: null,
          uf: null,
          municipioIbge: null,
          regimeId: null,
          grupo: "Geral",
          ativa: true,
          motivoInativacao: null,
          obrigacaoIds: [],
          // já vem com o responsável padrão de cada departamento (pode trocar antes de salvar)
          responsaveis: Object.fromEntries(departamentos.filter((d) => d.responsavelPadraoId).map((d) => [d.id, d.responsavelPadraoId!])),
        }}
      />
      <p className="text-sm text-text-muted">Os contatos da empresa são cadastrados depois de salvar.</p>
    </div>
  );
}
