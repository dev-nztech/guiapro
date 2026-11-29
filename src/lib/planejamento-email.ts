// Planejamento semanal por e-mail: na segunda, cada colaborador que pediu recebe as demandas dele da semana
// (pelo prazo técnico) e as atrasadas. Quem configura é o próprio usuário em Meu perfil.
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { addDias, fromIso } from "./prazos";
import { enviarGuia, smtpConfigurado } from "./email";
import { competencia, dataCurta } from "./formato";

export function segundaDaSemana(iso: string) {
  const dow = fromIso(iso).getUTCDay();
  return addDias(iso, dow === 0 ? -6 : 1 - dow);
}

export const querPlanejamento = (cfg: unknown) => Boolean((cfg as { planejamentoEmail?: boolean } | null)?.planejamentoEmail);
export const emailValido = (x: string | null | undefined) => Boolean(x && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));

export async function textoPlanejamento(usuarioId: number, escritorioId: number, hoje: string) {
  const ini = segundaDaSemana(hoje), fim = addDias(ini, 6);
  const base = db
    .select({ prazoTecnico: t.demandas.prazoTecnico, prazoLegal: t.demandas.prazoLegal, competencia: t.demandas.competencia, obrigacao: t.obrigacoes.nome, competenciaRef: t.obrigacoes.competenciaRef, empresa: t.empresas.razaoSocial, min: t.obrigacoes.tempoPrevistoMin })
    .from(t.demandas)
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId));
  const abertas = and(eq(t.demandas.escritorioId, escritorioId), eq(t.demandas.responsavelId, usuarioId), inArray(t.demandas.status, ["pendente", "justificada"]));
  const [semana, atrasadas] = await Promise.all([
    base.where(and(abertas, sql`${t.demandas.prazoTecnico} BETWEEN ${ini} AND ${fim}`)).orderBy(asc(t.demandas.prazoTecnico), asc(t.obrigacoes.nome)),
    base.where(and(abertas, lt(t.demandas.prazoLegal, hoje))).orderBy(asc(t.demandas.prazoLegal)).limit(100),
  ]);
  const linha = (d: (typeof semana)[number]) => `• ${dataCurta(d.prazoTecnico)} – ${d.obrigacao} (${competencia(d.competencia, d.competenciaRef)}) – ${d.empresa}${d.prazoLegal !== d.prazoTecnico ? ` [legal ${dataCurta(d.prazoLegal)}]` : ""}`;
  const minutos = semana.reduce((s, d) => s + (d.min ?? 0), 0);
  const texto =
    `Planejamento da semana ${dataCurta(ini)} a ${dataCurta(fim)}\n\n` +
    (semana.length ? `${semana.length} demanda(s) com prazo técnico nesta semana${minutos ? ` (~${Math.round(minutos / 60)} h previstas)` : ""}:\n${semana.map(linha).join("\n")}` : "Nenhuma demanda com prazo técnico nesta semana.") +
    (atrasadas.length ? `\n\nATRASADAS (${atrasadas.length}):\n${atrasadas.map(linha).join("\n")}` : "") +
    `\n\nVeja no sistema: ${process.env.APP_URL ?? ""}/painel/semana`;
  return { texto, ini, total: semana.length + atrasadas.length };
}

export async function enviarPlanejamentos(escritorioId: number, hoje: string, soUsuarioId?: number): Promise<{ enviados: number; aviso?: string }> {
  if (!smtpConfigurado()) return { enviados: 0, aviso: "E-mail não configurado." };
  const us = await db.select({ id: t.usuarios.id, login: t.usuarios.email, nome: t.usuarios.nome, cfg: t.usuarios.painelConfig, smtpUsuario: t.usuarios.smtpUsuario, enviadoEm: t.usuarios.planejamentoEnviadoEm }).from(t.usuarios).where(and(eq(t.usuarios.escritorioId, escritorioId), eq(t.usuarios.ativo, true)));
  const semana = segundaDaSemana(hoje);
  let enviados = 0;
  for (const u of us) {
    if (soUsuarioId ? u.id !== soUsuarioId : !querPlanejamento(u.cfg)) continue;
    // o cron rodou de novo na mesma semana: não manda em dobro (o botão "Enviar o meu" manda sempre)
    if (!soUsuarioId && u.enviadoEm && u.enviadoEm >= semana) continue;
    const para = emailValido(u.login) ? u.login : emailValido(u.smtpUsuario) ? u.smtpUsuario! : null;
    if (!para) continue;
    const { texto, ini } = await textoPlanejamento(u.id, escritorioId, hoje);
    await enviarGuia({ escritorioId, para: [para], assunto: `Seu planejamento da semana – ${dataCurta(ini)}`, texto: `Olá, ${u.nome.split(" ")[0]}!\n\n${texto}`, anexos: [] });
    await db.update(t.usuarios).set({ planejamentoEnviadoEm: semana }).where(eq(t.usuarios.id, u.id));
    enviados++;
  }
  return { enviados };
}
