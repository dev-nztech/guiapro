// Mensagens, anexos e avisos por e-mail das solicitações (usado pelo escritório e pelo portal).
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { salvarArquivo, validarArquivo } from "./arquivos";
import { enviarGuia, smtpConfigurado } from "./email";

export const MAX_ARQUIVOS = 5;

export async function arquivosDoForm(form: FormData): Promise<{ arquivos: File[]; erro: string | null }> {
  const arquivos = form.getAll("arquivos").filter((f): f is File => f instanceof File && f.size > 0);
  if (arquivos.length > MAX_ARQUIVOS) return { arquivos: [], erro: `Envie no máximo ${MAX_ARQUIVOS} arquivos por mensagem.` };
  for (const f of arquivos) {
    const e = await validarArquivo(f);
    if (e) return { arquivos: [], erro: `${f.name}: ${e}` };
  }
  return { arquivos, erro: null };
}

export async function registrarMensagem(p: {
  solicitacaoId: number;
  usuarioId?: number | null;
  contatoId?: number | null;
  tipo: "mensagem" | "nota_interna" | "evento";
  texto: string;
  arquivos?: File[];
}): Promise<number> {
  const [res] = await db.insert(t.solicitacaoMensagens).values({
    solicitacaoId: p.solicitacaoId,
    usuarioId: p.usuarioId ?? null,
    contatoId: p.contatoId ?? null,
    tipo: p.tipo,
    texto: p.texto,
  });
  const mensagemId = (res as unknown as { insertId: number }).insertId;
  for (const f of p.arquivos ?? []) {
    const rel = await salvarArquivo(f);
    await db.insert(t.solicitacaoAnexos).values({
      solicitacaoId: p.solicitacaoId,
      mensagemId,
      interno: p.tipo === "nota_interna",
      arquivoPath: rel,
      nomeOriginal: f.name.slice(0, 255),
      mime: f.type,
      tamanhoBytes: f.size,
    });
  }
  return mensagemId;
}

const urlPortal = () => `${(process.env.APP_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "").replace(/\/api\/auth$/, "")}/portal`;

/** Avisa o cliente por e-mail que há resposta no portal. Devolve um texto curto para a tela. */
export async function avisarClienteSolicitacao(solicitacaoId: number, trecho: string): Promise<string> {
  if (!smtpConfigurado()) return " (e-mail não configurado: cliente não avisado)";
  const [sol] = await db
    .select({ assunto: t.solicitacoes.assunto, escritorioId: t.solicitacoes.escritorioId, empresaId: t.solicitacoes.empresaId, contatoId: t.solicitacoes.abertaPorContato, origem: t.solicitacoes.origem })
    .from(t.solicitacoes)
    .where(eq(t.solicitacoes.id, solicitacaoId));
  if (!sol?.empresaId || sol.origem !== "cliente") return "";
  let emails: string[] = [];
  if (sol.contatoId) {
    const [c] = await db.select({ email: t.contatos.email }).from(t.contatos).where(eq(t.contatos.id, sol.contatoId));
    if (c?.email) emails = [c.email];
  }
  if (!emails.length) {
    const cs = await db
      .select({ email: t.contatos.email })
      .from(t.contatos)
      .where(and(eq(t.contatos.empresaId, sol.empresaId), eq(t.contatos.portalAtivo, true), isNotNull(t.contatos.email)));
    emails = cs.map((c) => c.email!).filter(Boolean);
  }
  if (!emails.length) return " (empresa sem contato com acesso ao portal: cliente não avisado)";
  const resumo = trecho.length > 400 ? `${trecho.slice(0, 400)}…` : trecho;
  try {
    await enviarGuia({
      escritorioId: sol.escritorioId,
      para: emails,
      assunto: `Resposta: ${sol.assunto} [#${solicitacaoId}]`,
      texto: `Olá,\n\nHá uma nova resposta na sua solicitação "${sol.assunto}":\n\n${resumo}\n\nPara ver a conversa completa e responder, acesse ${urlPortal()}\n`,
      anexos: [],
    });
    return " Cliente avisado por e-mail.";
  } catch (e) {
    return ` (o aviso por e-mail falhou: ${String((e as Error).message).slice(0, 200)})`;
  }
}

/** Responsável padrão de uma nova solicitação: o da empresa no departamento, senão o padrão do departamento. */
export async function responsavelPadrao(empresaId: number | null, departamentoId: number | null): Promise<number | null> {
  if (!departamentoId) return null;
  if (empresaId) {
    const [r] = await db
      .select({ u: t.empresaResponsaveis.usuarioId })
      .from(t.empresaResponsaveis)
      .where(and(eq(t.empresaResponsaveis.empresaId, empresaId), eq(t.empresaResponsaveis.departamentoId, departamentoId)));
    if (r?.u) return r.u;
  }
  const [d] = await db.select({ u: t.departamentos.responsavelPadraoId }).from(t.departamentos).where(eq(t.departamentos.id, departamentoId));
  return d?.u ?? null;
}

export async function tocarSolicitacao(id: number, campos: Partial<typeof t.solicitacoes.$inferInsert>) {
  await db.update(t.solicitacoes).set({ ...campos, updatedAt: sql`CURRENT_TIMESTAMP(3)` as unknown as Date }).where(eq(t.solicitacoes.id, id));
}
