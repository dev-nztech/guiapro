import nodemailer, { type Transporter } from "nodemailer";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";

export function smtpConfigurado(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
}

let transporte: Transporter | null = null;
function obterTransporte() {
  if (!smtpConfigurado()) throw new Error("E-mail não configurado: preencha SMTP_HOST, SMTP_USER e SMTP_PASSWORD no .env.local.");
  transporte ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    disableUrlAccess: true, // anexos só de arquivos locais, nunca buscados por URL (SSRF)
  });
  return transporte;
}

export interface EnvioGuia {
  para: string[];
  assunto: string;
  texto: string;
  anexos: { nome: string; caminho: string; mime: string }[];
  /** usa o remetente configurado em Configurações para este escritório */
  escritorioId?: number;
  /** quem está enviando: usa o SMTP próprio, a assinatura e a cópia oculta dele, se configurados */
  usuarioId?: number | null;
  /** empresa do envio: respeita "não enviar e-mails para esta empresa" */
  empresaId?: number;
  /** anexos de demanda: inclui no texto um link de download que registra a leitura (envelope) */
  anexoIds?: number[];
}

async function dadosDoUsuario(usuarioId: number) {
  const [u] = await db
    .select({ nome: t.usuarios.nome, host: t.usuarios.smtpHost, porta: t.usuarios.smtpPorta, user: t.usuarios.smtpUsuario, senha: t.usuarios.smtpSenha, assinatura: t.usuarios.emailAssinatura, cco: t.usuarios.emailCco })
    .from(t.usuarios)
    .where(eq(t.usuarios.id, usuarioId))
    .limit(1);
  return u;
}

/** Tira os endereços bloqueados e recusa empresa com envio desativado. */
export async function destinatariosPermitidos(escritorioId: number | undefined, empresaId: number | undefined, para: string[]): Promise<string[]> {
  if (empresaId) {
    const [emp] = await db.select({ b: t.empresas.bloquearEnvio }).from(t.empresas).where(eq(t.empresas.id, empresaId)).limit(1);
    if (emp?.b) throw new Error("Envio de e-mail desativado para esta empresa (cadastro da empresa).");
  }
  if (!escritorioId || !para.length) return para;
  const bloq = await db.select({ email: t.emailBloqueados.email }).from(t.emailBloqueados).where(and(eq(t.emailBloqueados.escritorioId, escritorioId), inArray(t.emailBloqueados.email, para.map((p) => p.toLowerCase()))));
  const set = new Set(bloq.map((b) => b.email.toLowerCase()));
  const ok = para.filter((p) => !set.has(p.toLowerCase()));
  if (!ok.length) throw new Error("Todos os destinatários estão na lista de e-mails bloqueados.");
  return ok;
}

export async function enviarGuia(e: EnvioGuia): Promise<void> {
  e = { ...e, para: await destinatariosPermitidos(e.escritorioId, e.empresaId, e.para) };
  let nome = process.env.MAIL_FROM_NAME || "";
  let responderPara: string | undefined;
  let logo: string | null = null;
  if (e.escritorioId) {
    const [cfg] = await db
      .select({ nome: t.configuracoes.remetenteNome, email: t.configuracoes.remetenteEmail, logo: t.configuracoes.logoPath })
      .from(t.configuracoes)
      .where(eq(t.configuracoes.escritorioId, e.escritorioId))
      .limit(1);
    if (cfg?.nome) nome = cfg.nome;
    if (cfg?.email) responderPara = cfg.email;
    if (cfg?.logo) logo = cfg.logo;
  }
  const u = e.usuarioId ? await dadosDoUsuario(e.usuarioId) : undefined;
  let corpo = e.texto;
  if (e.anexoIds?.length) {
    const { linksDeLeitura } = await import("./leitura-guia");
    corpo += await linksDeLeitura(e.anexoIds);
  }
  const texto = u?.assinatura ? `${corpo}\n\n--\n${u.assinatura}` : corpo;
  const bcc = u?.cco || undefined;
  const anexos: { filename: string; path: string; contentType?: string; cid?: string }[] = e.anexos.map((a) => ({ filename: a.nome, path: a.caminho, contentType: a.mime }));
  // com logo: versão HTML com o logo no topo (o texto puro continua indo junto)
  let html: string | undefined;
  if (logo) {
    const { caminhoAbsoluto } = await import("./arquivos");
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const comLinks = esc(texto).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>");
    html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1f2937"><img src="cid:logo-escritorio" alt="" style="max-height:60px;max-width:220px"><br><br>${comLinks}</div>`;
    anexos.push({ filename: logo.endsWith(".png") ? "logo.png" : "logo.jpg", path: caminhoAbsoluto(logo), cid: "logo-escritorio" });
  }
  // SMTP próprio do usuário: sai da conta dele, com o nome dele
  if (u?.host && u.user && u.senha) {
    const { decifrar } = await import("./cifra");
    const tr = nodemailer.createTransport({ host: u.host, port: u.porta ?? 587, secure: (u.porta ?? 587) === 465, auth: { user: u.user, pass: decifrar(u.senha) }, disableUrlAccess: true });
    await tr.sendMail({ from: `"${u.nome.replace(/"/g, "")}" <${u.user}>`, replyTo: responderPara, to: e.para.join(", "), bcc, subject: e.assunto, text: texto, html, attachments: anexos });
    return;
  }
  // O endereço do From fica o da conta SMTP (Gmail e outros reescrevem ou recusam outro endereço);
  // o e-mail do escritório vai no Reply-To, para as respostas dos clientes chegarem nele.
  const remetente = process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER!;
  await obterTransporte().sendMail({
    from: nome ? `"${nome.replace(/"/g, "")}" <${remetente}>` : remetente,
    replyTo: responderPara && responderPara !== remetente ? responderPara : undefined,
    to: e.para.join(", "),
    bcc,
    subject: e.assunto,
    text: texto,
    html,
    attachments: anexos,
  });
}
