// Avisos de vencimento de certificados: e-mail ao responsável interno e, se marcado, aos contatos da empresa.
import { and, eq, isNotNull } from "drizzle-orm";
import { db, t } from "@/db";
import { avisoDevido, diasAte, lerLimites } from "./certificados";
import { enviarGuia, smtpConfigurado } from "./email";
import { dataCurta, formatarDocumento } from "./formato";
import { emailValido } from "./planejamento-email";

export async function avisarCertificados(escritorioId: number, hoje: string): Promise<{ avisos: number; aviso?: string }> {
  if (!smtpConfigurado()) return { avisos: 0, aviso: "E-mail não configurado no .env.local; nenhum aviso enviado." };
  const [cfg] = await db.select({ dias: t.configuracoes.certAvisoDias }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  const limites = lerLimites(cfg?.dias);
  const certs = await db
    .select({
      c: t.certificados,
      empresa: t.empresas.razaoSocial,
      respEmail: t.usuarios.email,
      respNome: t.usuarios.nome,
    })
    .from(t.certificados)
    .leftJoin(t.empresas, eq(t.empresas.id, t.certificados.empresaId))
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.certificados.responsavelId))
    .where(and(eq(t.certificados.escritorioId, escritorioId), eq(t.certificados.renovado, false)));

  let avisos = 0;
  for (const { c, empresa, respEmail } of certs) {
    const dias = diasAte(hoje, c.validoAte);
    const faixa = avisoDevido(dias, limites, c.ultimoAvisoDias, c.renovado);
    if (faixa === null) continue;
    const para = new Set<string>();
    if (respEmail) para.add(respEmail);
    if (c.avisarCliente && c.empresaId) {
      const contatos = await db
        .select({ email: t.contatos.email })
        .from(t.contatos)
        .where(and(eq(t.contatos.empresaId, c.empresaId), eq(t.contatos.recebeGuias, true), isNotNull(t.contatos.email)));
      contatos.forEach((x) => x.email && para.add(x.email));
    }
    if (para.size) {
      const quando = dias < 0 ? `venceu em ${dataCurta(c.validoAte)}` : dias === 0 ? "vence hoje" : `vence em ${dias} dia(s), no dia ${dataCurta(c.validoAte)}`;
      await enviarGuia({
        escritorioId,
        empresaId: c.avisarCliente && c.empresaId ? c.empresaId : undefined,
        para: [...para],
        assunto: `Certificado digital ${dias < 0 ? "vencido" : "a vencer"}: ${c.titular}`,
        texto:
          `Olá,\n\nO certificado digital ${c.tipo} de ${c.titular}${c.documento ? ` (${formatarDocumento(c.documento)})` : ""}${empresa && empresa !== c.titular ? `, da empresa ${empresa},` : ""} ${quando}.\n\n` +
          `Sem o certificado válido não conseguimos transmitir declarações e emitir guias em nome da empresa. ` +
          `Providencie a renovação e nos avise quando estiver pronta.\n\nObrigado.`,
        anexos: [],
      });
      avisos++;
    }
    await db.update(t.certificados).set({ ultimoAvisoEm: hoje, ultimoAvisoDias: faixa }).where(eq(t.certificados.id, c.id));
  }
  return { avisos };
}

/**
 * Relatório diário aos administradores: certificados vencidos e os que vencem em até N dias (Configurações).
 * Um e-mail por dia (guarda a data do último envio); `forcar` manda de novo (botão "Enviar agora").
 */
export async function relatorioCertificadosAdmins(escritorioId: number, hoje: string, opcoes: { forcar?: boolean } = {}): Promise<{ destinatarios: number; certificados: number; aviso?: string }> {
  if (!smtpConfigurado()) return { destinatarios: 0, certificados: 0, aviso: "E-mail não configurado; relatório não enviado." };
  const [cfg] = await db
    .select({ ativo: t.configuracoes.certRelatorioAdmin, dias: t.configuracoes.certRelatorioDias, enviadoEm: t.configuracoes.certRelatorioEnviadoEm })
    .from(t.configuracoes)
    .where(eq(t.configuracoes.escritorioId, escritorioId))
    .limit(1);
  if (!opcoes.forcar && cfg && !cfg.ativo) return { destinatarios: 0, certificados: 0, aviso: "Relatório diário desativado em Certificados." };
  if (!opcoes.forcar && cfg?.enviadoEm === hoje) return { destinatarios: 0, certificados: 0, aviso: "Relatório de hoje já enviado." };
  const limite = cfg?.dias ?? 5;

  const certs = (
    await db
      .select({ titular: t.certificados.titular, documento: t.certificados.documento, tipo: t.certificados.tipo, validoAte: t.certificados.validoAte, empresa: t.empresas.razaoSocial, responsavel: t.usuarios.nome })
      .from(t.certificados)
      .leftJoin(t.empresas, eq(t.empresas.id, t.certificados.empresaId))
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.certificados.responsavelId))
      .where(and(eq(t.certificados.escritorioId, escritorioId), eq(t.certificados.renovado, false)))
  )
    .map((c) => ({ ...c, dias: diasAte(hoje, c.validoAte) }))
    .filter((c) => c.dias <= limite)
    .sort((a, b) => a.dias - b.dias);
  if (!certs.length) return { destinatarios: 0, certificados: 0, aviso: `Nenhum certificado vencido ou vencendo em até ${limite} dia(s): nada a enviar.` };

  const admins = await db
    .select({ login: t.usuarios.email, smtp: t.usuarios.smtpUsuario })
    .from(t.usuarios)
    .where(and(eq(t.usuarios.escritorioId, escritorioId), eq(t.usuarios.ativo, true), eq(t.usuarios.papel, "admin")));
  const para = [...new Set(admins.map((a) => (emailValido(a.login) ? a.login : emailValido(a.smtp) ? a.smtp! : null)).filter((e): e is string => Boolean(e)))];
  if (!para.length) return { destinatarios: 0, certificados: certs.length, aviso: "Nenhum administrador com e-mail válido no login para receber o relatório." };

  const linha = (c: (typeof certs)[number]) =>
    `• ${c.titular}${c.documento ? ` (${formatarDocumento(c.documento)})` : ""}${c.empresa && c.empresa !== c.titular ? ` — ${c.empresa}` : ""}\n` +
    `  ${c.tipo} · ${c.dias < 0 ? `venceu em ${dataCurta(c.validoAte)} (há ${-c.dias} dia(s))` : c.dias === 0 ? `vence HOJE (${dataCurta(c.validoAte)})` : `vence em ${dataCurta(c.validoAte)} (faltam ${c.dias} dia(s))`}` +
    `${c.responsavel ? ` · responsável: ${c.responsavel}` : ""}`;
  const vencidos = certs.filter((c) => c.dias < 0);
  const vencendo = certs.filter((c) => c.dias >= 0);
  const url = (process.env.APP_URL || process.env.AUTH_URL || "").replace(/\/$/, "");
  const texto =
    `Relatório diário de certificados digitais — ${dataCurta(hoje)}\n\n` +
    (vencidos.length ? `VENCIDOS (${vencidos.length})\n${vencidos.map(linha).join("\n")}\n\n` : "") +
    (vencendo.length ? `VENCENDO EM ATÉ ${limite} DIA(S) (${vencendo.length})\n${vencendo.map(linha).join("\n")}\n\n` : "") +
    (url ? `Ver no GuiaPro: ${url}/certificados?situacao=a_vencer\n\n` : "") +
    `Você recebe este e-mail por ser administrador. Para mudar, acesse Certificados › Relatório diário aos administradores.`;
  await enviarGuia({
    escritorioId,
    para,
    assunto: `[GuiaPro] Certificados: ${vencidos.length} vencido(s), ${vencendo.length} vencendo em até ${limite} dia(s)`,
    texto,
    anexos: [],
  });
  await db.update(t.configuracoes).set({ certRelatorioEnviadoEm: hoje }).where(eq(t.configuracoes.escritorioId, escritorioId));
  return { destinatarios: para.length, certificados: certs.length };
}
