import "server-only";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db, t } from "@/db";

const COOKIE = "portal_sessao";
const DURACAO_MS = 8 * 60 * 60 * 1000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export interface SessaoPortal {
  contatoId: number;
  nome: string;
  email: string;
  empresaId: number;
  empresa: string;
  escritorioId: number;
  escritorio: string;
}

export async function criarSessaoPortal(contatoId: number) {
  const token = randomBytes(32).toString("hex");
  const expira = new Date(Date.now() + DURACAO_MS);
  await db.delete(t.portalSessoes).where(lt(t.portalSessoes.expiraEm, new Date())); // limpeza
  await db.insert(t.portalSessoes).values({ tokenHash: hash(token), contatoId, expiraEm: expira });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expira,
  });
}

export async function encerrarSessaoPortal() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(t.portalSessoes).where(eq(t.portalSessoes.tokenHash, hash(token)));
  jar.delete(COOKIE);
}

/** Sessão do portal ou null. Confere a cada requisição que o contato continua com acesso. */
export const sessaoPortal = cache(async (): Promise<SessaoPortal | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const [r] = await db
    .select({
      contatoId: t.contatos.id,
      nome: t.contatos.nome,
      email: t.contatos.email,
      ativo: t.contatos.portalAtivo,
      empresaId: t.empresas.id,
      empresa: t.empresas.razaoSocial,
      empresaAtiva: t.empresas.ativa,
      escritorioId: t.escritorios.id,
      escritorio: t.escritorios.nome,
    })
    .from(t.portalSessoes)
    .innerJoin(t.contatos, eq(t.contatos.id, t.portalSessoes.contatoId))
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .innerJoin(t.escritorios, eq(t.escritorios.id, t.empresas.escritorioId))
    .where(and(eq(t.portalSessoes.tokenHash, hash(token)), gt(t.portalSessoes.expiraEm, new Date())))
    .limit(1);
  if (!r || !r.ativo || !r.empresaAtiva || !r.email) return null;
  return { contatoId: r.contatoId, nome: r.nome, email: r.email, empresaId: r.empresaId, empresa: r.empresa, escritorioId: r.escritorioId, escritorio: r.escritorio };
});

export async function exigirSessaoPortal(): Promise<SessaoPortal> {
  const s = await sessaoPortal();
  if (!s) redirect("/portal/login");
  return s;
}

/** Outras empresas em que a mesma pessoa (mesmo e-mail) tem acesso ao portal no mesmo escritório. */
export function outrosAcessos(s: SessaoPortal) {
  return db
    .select({ contatoId: t.contatos.id, empresa: t.empresas.razaoSocial })
    .from(t.contatos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .where(
      and(
        eq(t.empresas.escritorioId, s.escritorioId),
        eq(t.contatos.portalAtivo, true),
        eq(t.empresas.ativa, true),
        sql`LOWER(${t.contatos.email}) = LOWER(${s.email})`,
      ),
    )
    .orderBy(t.empresas.razaoSocial);
}

/** Guias e documentos enviados ao cliente (os que já saíram por e-mail ou estão disponíveis no portal). */
export function documentosDoCliente(s: SessaoPortal, limite = 50, offset = 0) {
  return db
    .select({
      id: t.demandaAnexos.id,
      nome: t.demandaAnexos.nomeOriginal,
      tamanho: t.demandaAnexos.tamanhoBytes,
      vencimento: t.demandaAnexos.vencimento,
      comentario: t.demandaAnexos.comentarioCliente,
      enviadoEm: t.demandaAnexos.enviadoEm,
      criadoEm: t.demandaAnexos.createdAt,
      lidoEm: t.demandaAnexos.lidoEm,
      obrigacao: t.obrigacoes.nome,
      competenciaRef: t.obrigacoes.competenciaRef,
      competencia: t.demandas.competencia,
      departamento: t.departamentos.nome,
    })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .where(
      and(
        eq(t.demandas.empresaId, s.empresaId),
        eq(t.demandas.escritorioId, s.escritorioId),
        eq(t.demandaAnexos.envioStatus, "enviado"),
        // respeita os departamentos de que o contato recebe guias (sem marcação = todos)
        sql`(NOT EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${s.contatoId})
             OR EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${s.contatoId} AND cd.departamento_id = ${t.departamentos.id}))`,
      ),
    )
    .orderBy(desc(t.demandaAnexos.createdAt))
    .limit(limite)
    .offset(offset);
}
