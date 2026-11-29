// Modelo de permissões (puro, sem banco). O administrador (papel "admin") tem tudo.
export type TipoUsuario = "socio" | "contador" | "gerente" | "analista" | "assistente" | "auxiliar";
export type VisibilidadeDemandas = "proprias" | "empresas_resp" | "todas";

export interface Permissoes {
  /** quais demandas da lista de entregas a pessoa vê */
  demandas: VisibilidadeDemandas;
  /** alterar prazos técnico/legal e voltar demanda para pendente */
  alterarPrazos: boolean;
  /** 0 nada · 1 listar · 2 alocar em empresas · 3 avulsa e retroativa · 4 cadastrar/editar */
  obrigacoes: 0 | 1 | 2 | 3 | 4;
  /** 0 nada · 1 ver · 2 cadastrar/editar (contatos, tags, importação) */
  empresas: 0 | 1 | 2;
  verHonorarios: boolean;
  /** 0 nada · 1 ver · 2 cadastrar/editar departamentos e regimes */
  departamentos: 0 | 1 | 2;
  usuarios: boolean;
  configuracoes: boolean;
  /** 0 nada · 1 os processos em que é gestor ou tem passo · 2 todos, iniciar e tocar · 3 + modelos, recorrentes e excluir */
  processos: 0 | 1 | 2 | 3;
  /** 0 nada · 1 as que é responsável ou abriu · 2 todas, respostas padrão e acesso dos clientes ao portal */
  solicitacoes: 0 | 1 | 2;
  /** AC Docs: 0 nada · 1 ver, validar, recusar e dispensar · 2 + matrizes, links, lembretes e lote */
  documentos: 0 | 1 | 2;
  /** relatórios gerenciais (insights, performance, responsáveis, e-mails) */
  relatorios: boolean;
}

export const rotulosTipo: Record<TipoUsuario, string> = {
  socio: "Sócio",
  contador: "Contador",
  gerente: "Encarregado / Gerente",
  analista: "Analista",
  assistente: "Assistente",
  auxiliar: "Auxiliar",
};

const TUDO: Permissoes = {
  demandas: "todas",
  alterarPrazos: true,
  obrigacoes: 4,
  empresas: 2,
  verHonorarios: true,
  departamentos: 2,
  usuarios: true,
  configuracoes: true,
  processos: 3,
  solicitacoes: 2,
  documentos: 2,
  relatorios: true,
};

/** Ponto de partida ao escolher o tipo; depois pode ser ajustado item a item. */
export const padraoPorTipo: Record<TipoUsuario, Permissoes> = {
  socio: TUDO,
  gerente: { ...TUDO, usuarios: false, configuracoes: false },
  contador: { demandas: "todas", alterarPrazos: true, obrigacoes: 3, empresas: 2, verHonorarios: false, departamentos: 1, usuarios: false, configuracoes: false, processos: 2, solicitacoes: 2, documentos: 2, relatorios: true },
  analista: { demandas: "empresas_resp", alterarPrazos: false, obrigacoes: 1, empresas: 1, verHonorarios: false, departamentos: 1, usuarios: false, configuracoes: false, processos: 2, solicitacoes: 1, documentos: 1, relatorios: false },
  assistente: { demandas: "proprias", alterarPrazos: false, obrigacoes: 1, empresas: 1, verHonorarios: false, departamentos: 0, usuarios: false, configuracoes: false, processos: 1, solicitacoes: 1, documentos: 1, relatorios: false },
  auxiliar: { demandas: "proprias", alterarPrazos: false, obrigacoes: 1, empresas: 1, verHonorarios: false, departamentos: 0, usuarios: false, configuracoes: false, processos: 1, solicitacoes: 1, documentos: 1, relatorios: false },
};

/** Junta o salvo no banco com o padrão do tipo (campos novos ganham o padrão). */
export function resolverPermissoes(papel: string, tipo: TipoUsuario, salvo: unknown): Permissoes {
  if (papel === "admin") return TUDO;
  const base = padraoPorTipo[tipo] ?? padraoPorTipo.analista;
  if (!salvo || typeof salvo !== "object") return base;
  return { ...base, ...(salvo as Partial<Permissoes>) };
}
