/**
 * Ferramentas que enxergam a instalação inteira (backup do banco, backup dos arquivos, armazenamento e órfãos)
 * não têm como separar os dados por escritório. Por isso só um administrador pode usá-las, e só enquanto
 * houver um único escritório no banco: com dois ou mais, o backup é feito no servidor (mysqldump), nunca pela tela.
 */
export type MotivoInstalacao = "ok" | "sem_permissao" | "varios_escritorios";

export function acessoInstalacao(u: { papel: string; configuracoes: boolean }, escritorios: number): MotivoInstalacao {
  if (u.papel !== "admin" || !u.configuracoes) return "sem_permissao";
  if (escritorios !== 1) return "varios_escritorios";
  return "ok";
}

export const MENSAGEM_INSTALACAO: Record<Exclude<MotivoInstalacao, "ok">, string> = {
  sem_permissao: "Só administradores podem usar o backup e o armazenamento.",
  varios_escritorios:
    "Há mais de um escritório neste banco: o backup e o armazenamento pela tela levariam dados de todos eles. Faça o backup no servidor.",
};
