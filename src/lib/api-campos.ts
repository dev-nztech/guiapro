import "server-only";
import { t } from "@/db";

export const camposDemanda = {
  id: t.demandas.id,
  empresa_id: t.demandas.empresaId,
  empresa: t.empresas.razaoSocial,
  cnpj_cpf: t.empresas.cnpjCpf,
  obrigacao_id: t.demandas.obrigacaoId,
  obrigacao: t.obrigacoes.nome,
  departamento: t.departamentos.nome,
  competencia: t.demandas.competencia,
  prazo_tecnico: t.demandas.prazoTecnico,
  prazo_legal: t.demandas.prazoLegal,
  status: t.demandas.status,
  protocolo: t.demandas.protocolo,
  entregue_em: t.demandas.entregueEm,
  responsavel: t.usuarios.nome,
  atualizada_em: t.demandas.updatedAt,
};
