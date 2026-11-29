"use server";
import { limparCampos, respostasEmTexto, validarRespostas } from "@/lib/formularios";
import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { criarSessaoPortal, encerrarSessaoPortal, exigirSessaoPortal, outrosAcessos } from "@/data/portal";
import { arquivosDoForm, registrarMensagem, responsavelPadrao, tocarSolicitacao } from "@/lib/solicitacoes-servico";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string>; id?: number } | null;

const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;

export async function entrar(_p: Estado, form: FormData): Promise<Estado> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 190);
  const senha = String(form.get("senha") ?? "");
  if (!email || !senha) return { msg: "Informe e-mail e senha." };
  const candidatos = await db
    .select({ id: t.contatos.id, hash: t.contatos.portalSenhaHash, falhas: t.contatos.portalFalhas, bloqueado: t.contatos.portalBloqueadoAte })
    .from(t.contatos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.contatos.empresaId))
    .where(and(sql`LOWER(${t.contatos.email}) = ${email}`, eq(t.contatos.portalAtivo, true), eq(t.empresas.ativa, true)));
  const agora = new Date();
  const ativos = candidatos.filter((c) => c.hash && !(c.bloqueado && c.bloqueado > agora));
  if (candidatos.length && !ativos.length) return { msg: "Acesso bloqueado por tentativas erradas. Tente de novo em 15 minutos." };
  for (const c of ativos) {
    if (await bcrypt.compare(senha, c.hash!)) {
      await db.update(t.contatos).set({ portalFalhas: 0, portalBloqueadoAte: null, portalUltimoAcesso: agora }).where(eq(t.contatos.id, c.id));
      await criarSessaoPortal(c.id);
      redirect("/portal");
    }
  }
  if (!candidatos.length) await bcrypt.hash(senha, 10); // mesmo tempo de resposta com ou sem e-mail cadastrado
  for (const c of ativos) {
    const falhas = c.falhas + 1;
    await db
      .update(t.contatos)
      .set({ portalFalhas: falhas >= MAX_FALHAS ? 0 : falhas, portalBloqueadoAte: falhas >= MAX_FALHAS ? new Date(Date.now() + BLOQUEIO_MS) : null })
      .where(eq(t.contatos.id, c.id));
  }
  return { msg: "E-mail ou senha incorretos." };
}

export async function sair() {
  await encerrarSessaoPortal();
  redirect("/portal/login");
}

export async function trocarEmpresa(form: FormData) {
  const s = await exigirSessaoPortal();
  const alvo = Number(form.get("contatoId"));
  const permitidos = await outrosAcessos(s);
  if (permitidos.some((p) => p.contatoId === alvo) && alvo !== s.contatoId) {
    await encerrarSessaoPortal();
    await criarSessaoPortal(alvo);
  }
  redirect("/portal");
}

export async function trocarSenha(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessaoPortal();
  const atual = String(form.get("atual") ?? "");
  const nova = String(form.get("nova") ?? "");
  const confirma = String(form.get("confirma") ?? "");
  if (nova.length < 8) return { erros: { nova: "Use pelo menos 8 caracteres" } };
  if (nova !== confirma) return { erros: { confirma: "As senhas não conferem" } };
  const [c] = await db.select({ hash: t.contatos.portalSenhaHash }).from(t.contatos).where(eq(t.contatos.id, s.contatoId));
  if (!c?.hash || !(await bcrypt.compare(atual, c.hash))) return { erros: { atual: "Senha atual incorreta" } };
  await db.update(t.contatos).set({ portalSenhaHash: await bcrypt.hash(nova, 10) }).where(eq(t.contatos.id, s.contatoId));
  return { ok: true, msg: "Senha alterada." };
}

export async function novaSolicitacaoPortal(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessaoPortal();
  let assunto = String(form.get("assunto") ?? "").trim().slice(0, 200);
  let texto = String(form.get("texto") ?? "").trim().slice(0, 10000);
  let departamentoId = Number(form.get("departamentoId")) || null;
  // formulário flexível: valida os campos e monta o texto com as respostas
  const formularioId = Number(form.get("formularioId")) || null;
  let respostas: { rotulo: string; valor: string }[] | null = null;
  if (formularioId) {
    const [f] = await db.select().from(t.solicitacaoFormularios).where(and(eq(t.solicitacaoFormularios.id, formularioId), eq(t.solicitacaoFormularios.escritorioId, s.escritorioId), eq(t.solicitacaoFormularios.ativo, true)));
    if (!f) return { msg: "Formulário indisponível." };
    const v = validarRespostas(limparCampos(f.campos), (i) => String(form.get(`campo_${i}`) ?? ""));
    if (Object.keys(v.erros).length) return { erros: v.erros, msg: "Confira os campos destacados." };
    respostas = v.respostas;
    assunto ||= f.nome.slice(0, 200);
    departamentoId ||= f.departamentoId;
    texto = `${respostasEmTexto(respostas)}${texto ? `\n\nObservações: ${texto}` : ""}`.slice(0, 10000);
  }
  if (assunto.length < 3) return { erros: { assunto: "Informe o assunto" } };
  if (texto.length < 2) return { erros: { texto: "Escreva a mensagem" } };
  if (departamentoId) {
    const [d] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(eq(t.departamentos.id, departamentoId), eq(t.departamentos.escritorioId, s.escritorioId)));
    if (!d) departamentoId = null;
  }
  const { arquivos, erro } = await arquivosDoForm(form);
  if (erro) return { msg: erro };
  const [res] = await db.insert(t.solicitacoes).values({
    escritorioId: s.escritorioId,
    empresaId: s.empresaId,
    departamentoId,
    responsavelId: await responsavelPadrao(s.empresaId, departamentoId),
    assunto,
    origem: "cliente",
    status: "aberta",
    abertaPorContato: s.contatoId,
    naoLidaEscritorio: true,
    formularioId,
    respostas,
  });
  const id = (res as unknown as { insertId: number }).insertId;
  await registrarMensagem({ solicitacaoId: id, contatoId: s.contatoId, tipo: "mensagem", texto, arquivos });
  revalidatePath("/portal");
  return { ok: true, id };
}

async function solicitacaoDoCliente(s: Awaited<ReturnType<typeof exigirSessaoPortal>>, id: number) {
  const [sol] = await db
    .select({ id: t.solicitacoes.id, status: t.solicitacoes.status })
    .from(t.solicitacoes)
    .where(and(eq(t.solicitacoes.id, id), eq(t.solicitacoes.empresaId, s.empresaId), eq(t.solicitacoes.escritorioId, s.escritorioId), eq(t.solicitacoes.origem, "cliente")));
  return sol;
}

export async function responderPortal(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessaoPortal();
  const sol = await solicitacaoDoCliente(s, Number(form.get("id")));
  if (!sol) return { msg: "Solicitação não encontrada." };
  const texto = String(form.get("texto") ?? "").trim().slice(0, 10000);
  if (texto.length < 1) return { erros: { texto: "Escreva a mensagem" } };
  const { arquivos, erro } = await arquivosDoForm(form);
  if (erro) return { msg: erro };
  await registrarMensagem({ solicitacaoId: sol.id, contatoId: s.contatoId, tipo: "mensagem", texto, arquivos });
  const reabre = sol.status === "finalizada" || sol.status === "aguardando_cliente";
  await tocarSolicitacao(sol.id, { naoLidaEscritorio: true, ...(reabre ? { status: "em_andamento" as const, finalizadaEm: null } : {}) });
  if (sol.status === "finalizada") await registrarMensagem({ solicitacaoId: sol.id, contatoId: s.contatoId, tipo: "evento", texto: "Reaberta pelo cliente" });
  revalidatePath(`/portal/solicitacoes/${sol.id}`);
  return { ok: true, msg: "Mensagem enviada." };
}

export async function avaliar(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessaoPortal();
  const sol = await solicitacaoDoCliente(s, Number(form.get("id")));
  if (!sol) return { msg: "Solicitação não encontrada." };
  if (sol.status !== "finalizada") return { msg: "Só dá para avaliar depois de finalizada." };
  const nota = Number(form.get("nota"));
  if (!(nota >= 1 && nota <= 5)) return { msg: "Escolha de 1 a 5 estrelas." };
  const comentario = String(form.get("comentario") ?? "").trim().slice(0, 500) || null;
  await db.update(t.solicitacoes).set({ avaliacao: nota, avaliacaoComentario: comentario }).where(eq(t.solicitacoes.id, sol.id));
  revalidatePath(`/portal/solicitacoes/${sol.id}`);
  return { ok: true, msg: "Obrigado pela avaliação!" };
}

export async function responderNps(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessaoPortal();
  const nota = Number(form.get("nota"));
  if (!Number.isInteger(nota) || nota < 0 || nota > 10) return { msg: "Escolha uma nota de 0 a 10." };
  const comentario = String(form.get("comentario") ?? "").trim().slice(0, 1000) || null;
  await db.insert(t.npsRespostas).values({ escritorioId: s.escritorioId, empresaId: s.empresaId, contatoId: s.contatoId, nota, comentario });
  revalidatePath("/portal");
  return { ok: true, msg: "Obrigado pela resposta!" };
}

export async function adiarNps(): Promise<Estado> {
  const s = await exigirSessaoPortal();
  // "agora não": guarda uma resposta sem nota não existe; usamos um cookie de 30 dias
  const { cookies } = await import("next/headers");
  (await cookies()).set(`nps_adiado_${s.contatoId}`, "1", { path: "/portal", maxAge: 30 * 86400, httpOnly: true, sameSite: "lax" });
  revalidatePath("/portal");
  return { ok: true };
}
