/**
 * Login com conta Microsoft (Entra ID / Azure) — regra de decisão, sem banco.
 * Só para usuários do escritório: contatos de clientes têm o login próprio do portal e nunca entram por aqui.
 *
 * Ordem:
 *  1. o locatário (tid) da conta tem de ser o configurado em um escritório com o login Microsoft ligado;
 *  2. conta já vinculada (oid) → entra com aquele usuário (se ativo e do mesmo escritório);
 *  3. senão, usuário com o mesmo e-mail → vincula a conta e entra (se ativo, do mesmo escritório e sem outra conta);
 *  4. senão, no modo "automático" → cria um usuário Contador (sem departamentos nem tags); no modo "cadastrados" → nega.
 */
export type ModoMicrosoft = "desligado" | "cadastrados" | "automatico";

export interface ClaimsMicrosoft {
  oid?: unknown;
  tid?: unknown;
  email?: unknown;
  preferred_username?: unknown;
  upn?: unknown;
  name?: unknown;
}

export interface UsuarioBase {
  id: number;
  escritorioId: number;
  ativo: boolean;
  azureOid: string | null;
}

export type DecisaoMicrosoft =
  | { tipo: "entrar"; usuarioId: number; vincular: boolean }
  | { tipo: "criar"; email: string; nome: string }
  | { tipo: "negar"; codigo: CodigoNegado };

export type CodigoNegado = "dados_invalidos" | "nao_habilitado" | "inativo" | "outro_escritorio" | "outra_conta" | "sem_usuario" | "convidado";

export const MENSAGENS_MICROSOFT: Record<CodigoNegado | "fora_do_horario" | "falha", string> = {
  dados_invalidos: "A Microsoft não devolveu os dados da conta. Tente de novo.",
  nao_habilitado: "O login com Microsoft não está liberado para esta conta. Fale com o administrador do GuiaPro.",
  inativo: "Seu usuário está inativo no GuiaPro. Fale com o administrador.",
  outro_escritorio: "Esta conta Microsoft pertence a outro escritório.",
  outra_conta: "Seu usuário do GuiaPro já está vinculado a outra conta Microsoft. Fale com o administrador.",
  sem_usuario: "Não existe usuário do GuiaPro com o e-mail desta conta Microsoft. Peça ao administrador para cadastrá-lo.",
  convidado: "Contas convidadas (de fora da organização) não podem ser cadastradas automaticamente. Peça ao administrador para cadastrá-la.",
  fora_do_horario: "Seu usuário não tem acesso neste dia ou horário. Fale com o administrador.",
  falha: "Não foi possível entrar com a Microsoft. Tente de novo.",
};

/** ID do locatário / aplicativo do Azure: GUID 00000000-0000-0000-0000-000000000000. */
export function ehGuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim());
}

/** Erro devolvido pelo Azure ao testar as credenciais (AADSTSnnnn) em português. */
export function traduzirErroAzure(descricao: string): string {
  const codigo = /AADSTS(\d+)/.exec(descricao)?.[1];
  const msgs: Record<string, string> = {
    "90002": "Locatário não encontrado: confira o ID do locatário (diretório).",
    "900023": "ID do locatário inválido.",
    "700016": "Aplicativo não encontrado neste locatário: confira o ID do aplicativo (cliente).",
    "7000215": "Segredo inválido. Use o VALOR do segredo (não o \"ID do segredo\").",
    "7000222": "O segredo do cliente venceu. Crie um novo no Azure e salve aqui.",
    "700023": "O aplicativo não aceita este tipo de acesso. Confira o registro no Azure.",
  };
  return (codigo && msgs[codigo]) || `O Azure recusou as credenciais${codigo ? ` (AADSTS${codigo})` : ""}.`;
}

/** Situação do segredo pelo vencimento informado: avisa com 30 dias de antecedência. */
export function situacaoSegredo(vence: string | null, hojeIso: string): { nivel: "sem_data" | "ok" | "atencao" | "vencido"; dias: number | null } {
  if (!vence) return { nivel: "sem_data", dias: null };
  const dias = Math.round((Date.parse(`${vence}T00:00:00Z`) - Date.parse(`${hojeIso}T00:00:00Z`)) / 86_400_000);
  return { nivel: dias < 0 ? "vencido" : dias <= 30 ? "atencao" : "ok", dias };
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** E-mails da conta (UPN e e-mail), em minúsculas e sem repetição. */
export function emailsDaConta(c: ClaimsMicrosoft): string[] {
  const lista = [c.preferred_username, c.email, c.upn].map((v) => texto(v).toLowerCase()).filter((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v));
  return [...new Set(lista)];
}

/** Conta convidada (B2B) no locatário: o UPN leva "#EXT#". */
export function ehConvidado(c: ClaimsMicrosoft): boolean {
  return [c.preferred_username, c.upn].some((v) => texto(v).toUpperCase().includes("#EXT#"));
}

/** Compara GUIDs sem diferença de maiúsculas e espaços. */
export function mesmoId(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
}

export function decidirLoginMicrosoft(e: {
  claims: ClaimsMicrosoft;
  /** escritório cujo locatário bate com o tid (null = nenhum) e o modo dele */
  escritorio: { id: number; modo: ModoMicrosoft } | null;
  /** usuário já vinculado a este oid (em qualquer escritório) */
  porOid: UsuarioBase | null;
  /** usuário com um dos e-mails da conta (em qualquer escritório) */
  porEmail: UsuarioBase | null;
}): DecisaoMicrosoft {
  const oid = texto(e.claims.oid);
  const emails = emailsDaConta(e.claims);
  if (!oid || !texto(e.claims.tid)) return { tipo: "negar", codigo: "dados_invalidos" };
  if (!e.escritorio || e.escritorio.modo === "desligado") return { tipo: "negar", codigo: "nao_habilitado" };
  const esc = e.escritorio.id;

  if (e.porOid) {
    if (e.porOid.escritorioId !== esc) return { tipo: "negar", codigo: "outro_escritorio" };
    if (!e.porOid.ativo) return { tipo: "negar", codigo: "inativo" };
    return { tipo: "entrar", usuarioId: e.porOid.id, vincular: false };
  }
  if (e.porEmail) {
    if (e.porEmail.escritorioId !== esc) return { tipo: "negar", codigo: "outro_escritorio" };
    if (!e.porEmail.ativo) return { tipo: "negar", codigo: "inativo" };
    if (e.porEmail.azureOid && !mesmoId(e.porEmail.azureOid, oid)) return { tipo: "negar", codigo: "outra_conta" };
    return { tipo: "entrar", usuarioId: e.porEmail.id, vincular: !e.porEmail.azureOid };
  }
  if (e.escritorio.modo !== "automatico") return { tipo: "negar", codigo: "sem_usuario" };
  if (ehConvidado(e.claims)) return { tipo: "negar", codigo: "convidado" };
  if (!emails.length) return { tipo: "negar", codigo: "dados_invalidos" };
  const nome = texto(e.claims.name) || emails[0].split("@")[0];
  return { tipo: "criar", email: emails[0], nome: nome.slice(0, 120) };
}
