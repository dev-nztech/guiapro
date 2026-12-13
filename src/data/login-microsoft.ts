import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { eq, inArray, ne, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { dentroDaJanela, descreverJanela } from "@/lib/acesso";
import { decifrar } from "@/lib/cifra";
import { registrarLog } from "@/lib/log-usuario";
import { decidirLoginMicrosoft, emailsDaConta, mesmoId, traduzirErroAzure, type ClaimsMicrosoft, type ModoMicrosoft } from "@/lib/login-microsoft";

export interface IntegracaoMicrosoft {
  escritorioId: number;
  escritorio: string;
  tenantId: string;
  clientId: string;
  segredo: string;
}

// O Auth.js monta a configuração a cada chamada (inclusive ao ler a sessão): cache curto evita ir ao banco toda hora.
let cache: { ate: number; lista: IntegracaoMicrosoft[] } | null = null;

/** Limpa o cache (ao salvar/remover a integração) para valer na hora. */
export function limparCacheMicrosoft() {
  cache = null;
}

/** Integrações ligadas (modo diferente de "desligado") com o segredo já decifrado. */
export async function integracoesMicrosoft(): Promise<IntegracaoMicrosoft[]> {
  if (cache && cache.ate > Date.now()) return cache.lista;
  let lista: IntegracaoMicrosoft[] = [];
  try {
    const linhas = await db
      .select({ escritorioId: t.microsoft365.escritorioId, escritorio: t.escritorios.nome, tenantId: t.microsoft365.tenantId, clientId: t.microsoft365.clientId, segredoCifrado: t.microsoft365.segredoCifrado })
      .from(t.microsoft365)
      .innerJoin(t.escritorios, eq(t.escritorios.id, t.microsoft365.escritorioId))
      .where(ne(t.microsoft365.modo, "desligado"));
    lista = linhas.flatMap((l) => {
      try {
        return [{ escritorioId: l.escritorioId, escritorio: l.escritorio, tenantId: l.tenantId, clientId: l.clientId, segredo: decifrar(l.segredoCifrado) }];
      } catch {
        return []; // chave do sistema trocada: segredo ilegível, a integração fica fora até salvar de novo
      }
    });
  } catch {
    lista = []; // banco sem a migração 021 ou fora do ar: o login por senha continua funcionando
  }
  cache = { ate: Date.now() + 60_000, lista };
  return lista;
}

/** Testa tenant + aplicativo + segredo pedindo um token ao Azure (não lê nada da organização). */
export async function testarCredenciaisMicrosoft(c: { tenantId: string; clientId: string; segredo: string }): Promise<{ ok: true } | { ok: false; erro: string }> {
  try {
    const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(c.tenantId)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: c.clientId, client_secret: c.segredo, scope: "https://graph.microsoft.com/.default" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (r.ok) return { ok: true };
    const corpo = (await r.json().catch(() => ({}))) as { error_description?: string };
    return { ok: false, erro: traduzirErroAzure(corpo.error_description ?? "") };
  } catch {
    return { ok: false, erro: "Não foi possível falar com a Microsoft (sem internet ou tempo esgotado)." };
  }
}

/** Usuário da sessão (mesmos campos do login por senha) ou o código do motivo da recusa. */
export type ResultadoMicrosoft =
  | { id: string; name: string; email: string; escritorioId: number; papel: string; podeDispensar: string }
  | { id: "negado"; erro: string };

const camposUsuario = { id: t.usuarios.id, escritorioId: t.usuarios.escritorioId, ativo: t.usuarios.ativo, azureOid: t.usuarios.azureOid };

/**
 * Converte a conta Microsoft (claims do id_token) no usuário do GuiaPro do escritório dono do botão usado,
 * vinculando ou criando conforme o modo da integração.
 */
export async function resolverLoginMicrosoft(claims: ClaimsMicrosoft, escritorioId: number): Promise<ResultadoMicrosoft> {
  const oid = typeof claims.oid === "string" ? claims.oid.trim().toLowerCase() : "";
  const tid = typeof claims.tid === "string" ? claims.tid.trim() : "";
  const emails = emailsDaConta(claims);
  const login = emails[0] ?? (oid || "microsoft");
  const negar = async (codigo: string, usuarioId?: number) => {
    await registrarLog({ escritorioId, usuarioId, login, acao: "login_falhou", detalhe: `Microsoft: ${codigo}` });
    return { id: "negado" as const, erro: codigo };
  };

  // lê de novo (sem cache): o modo pode ter acabado de mudar
  const [integ] = await db.select({ tenantId: t.microsoft365.tenantId, modo: t.microsoft365.modo }).from(t.microsoft365).where(eq(t.microsoft365.escritorioId, escritorioId)).limit(1);
  const [cfg] = await db.select({ minutos: t.configuracoes.expedienteMinutos }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  const liberado = integ && integ.modo !== "desligado" && mesmoId(integ.tenantId, tid);

  const [porOid] = oid ? await db.select(camposUsuario).from(t.usuarios).where(eq(t.usuarios.azureOid, oid)).limit(1) : [];
  const [porEmail] = !porOid && emails.length ? await db.select(camposUsuario).from(t.usuarios).where(inArray(sql`LOWER(${t.usuarios.email})`, emails)).limit(1) : [];

  const d = decidirLoginMicrosoft({ claims, escritorio: liberado ? { id: escritorioId, modo: integ.modo as ModoMicrosoft } : null, porOid: porOid ?? null, porEmail: porEmail ?? null });
  if (d.tipo === "negar") return negar(d.codigo, porOid?.id ?? porEmail?.id);

  let usuarioId: number;
  let criado = false;
  if (d.tipo === "criar") {
    // perfil padrão Contador (permissões do tipo), sem departamentos nem tags; senha aleatória que ninguém conhece
    try {
      const [r] = await db.insert(t.usuarios).values({
        escritorioId,
        nome: d.nome,
        email: d.email,
        senhaHash: await bcrypt.hash(randomBytes(32).toString("base64"), 10),
        azureOid: oid,
        papel: "colaborador",
        tipo: "contador",
        minutosUteisDia: cfg?.minutos ?? 480,
      }).$returningId();
      usuarioId = r.id;
      criado = true;
    } catch {
      return negar("falha");
    }
  } else {
    usuarioId = d.usuarioId;
    if (d.vincular) await db.update(t.usuarios).set({ azureOid: oid }).where(eq(t.usuarios.id, usuarioId));
  }

  const [u] = await db.select().from(t.usuarios).where(eq(t.usuarios.id, usuarioId)).limit(1);
  if (!u) return negar("falha");
  const janela = { dias: u.acessoDias, inicio: u.acessoInicio, fim: u.acessoFim };
  if (u.papel !== "admin" && !dentroDaJanela(janela)) {
    await registrarLog({ escritorioId: u.escritorioId, usuarioId: u.id, login: u.email, acao: "fora_do_horario", detalhe: descreverJanela(janela) });
    return { id: "negado", erro: "fora_do_horario" };
  }
  await db.update(t.usuarios).set({ ultimoAcesso: new Date() }).where(eq(t.usuarios.id, u.id));
  await registrarLog({ escritorioId: u.escritorioId, usuarioId: u.id, login: u.email, acao: "login", detalhe: criado ? "Microsoft (usuário criado automaticamente como Contador)" : d.tipo === "entrar" && d.vincular ? "Microsoft (conta vinculada)" : "Microsoft" });
  return { id: String(u.id), name: u.nome, email: u.email, escritorioId: u.escritorioId, papel: u.papel, podeDispensar: u.podeDispensar };
}
