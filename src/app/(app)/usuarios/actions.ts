"use server";
import bcrypt from "bcryptjs";
import { and, eq, inArray, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao, exigirSessao } from "@/data/sessao";
import type { Permissoes } from "@/lib/permissoes";
import { registrarLog } from "@/lib/log-usuario";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string> } | null;
const errosDe = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));
const bool = z.preprocess((v) => v === "on", z.boolean());

const usuarioSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  nome: z.string().trim().min(2, "Informe o nome").max(120),
  login: z.string().trim().toLowerCase().min(3, "Mínimo 3 caracteres").max(190).regex(/^[a-z0-9._@-]+$/, "Use letras, números, ponto, hífen, _ ou @"),
  papel: z.enum(["admin", "colaborador"]),
  tipo: z.enum(["socio", "contador", "gerente", "analista", "assistente", "auxiliar"]),
  podeDispensar: z.enum(["nao", "sim", "sim_justificativa", "massa"]),
  ativo: bool,
  senha: z.string().max(100).optional(),
  // permissões
  p_demandas: z.enum(["proprias", "empresas_resp", "todas"]),
  p_alterarPrazos: bool,
  p_obrigacoes: z.coerce.number().int().min(0).max(4),
  p_empresas: z.coerce.number().int().min(0).max(2),
  p_verHonorarios: bool,
  p_departamentos: z.coerce.number().int().min(0).max(2),
  p_usuarios: bool,
  p_configuracoes: bool,
  p_processos: z.coerce.number().int().min(0).max(3).default(1),
  p_solicitacoes: z.coerce.number().int().min(0).max(2).default(1),
  p_documentos: z.coerce.number().int().min(0).max(2).default(1),
  p_relatorios: bool,
});

/** Desfaz o vínculo com a conta Microsoft: no próximo login com Microsoft o vínculo é refeito pelo e-mail. */
export async function desvincularMicrosoft(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.usuarios);
  const id = Number(form.get("id"));
  const [alvo] = await db.select({ papel: t.usuarios.papel, email: t.usuarios.email }).from(t.usuarios).where(and(eq(t.usuarios.id, id), eq(t.usuarios.escritorioId, s.escritorioId))).limit(1);
  if (!alvo) return { msg: "Usuário não encontrado." };
  if (alvo.papel === "admin" && s.papel !== "admin") return { msg: "Só um administrador pode alterar outro administrador." };
  await db.update(t.usuarios).set({ azureOid: null }).where(and(eq(t.usuarios.id, id), eq(t.usuarios.escritorioId, s.escritorioId)));
  revalidatePath(`/usuarios/${id}`);
  return { ok: true, msg: "Conta Microsoft desvinculada." };
}

export async function salvarUsuario(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.usuarios);
  const bruto = Object.fromEntries(form.entries());
  const p = usuarioSchema.safeParse({ ...bruto, id: bruto.id || undefined });
  if (!p.success) return { erros: errosDe(p.error) };
  const v = p.data;
  if (!v.id && (!v.senha || v.senha.length < 8)) return { erros: { senha: "Senha com no mínimo 8 caracteres" } };
  if (v.id && v.senha && v.senha.length < 8) return { erros: { senha: "Senha com no mínimo 8 caracteres" } };
  if (v.id === s.userId && (v.papel !== "admin" || !v.ativo) && s.papel === "admin")
    return { msg: "Você não pode tirar o seu próprio acesso de administrador." };
  if (v.papel === "admin" && s.papel !== "admin") return { msg: "Só um administrador pode criar outro administrador." };
  if (v.id) {
    // o usuário precisa ser deste escritório (sem isso, restrições de outro escritório seriam trocadas)
    const [alvo] = await db.select({ papel: t.usuarios.papel }).from(t.usuarios).where(and(eq(t.usuarios.id, v.id), eq(t.usuarios.escritorioId, s.escritorioId))).limit(1);
    if (!alvo) return { msg: "Usuário não encontrado." };
    // quem tem só a permissão "usuários" não mexe em administrador (senha, 2FA, inativação)
    if (alvo.papel === "admin" && s.papel !== "admin") return { msg: "Só um administrador pode alterar outro administrador." };
  }

  const [dup] = await db
    .select({ id: t.usuarios.id })
    .from(t.usuarios)
    .where(v.id ? and(eq(t.usuarios.email, v.login), ne(t.usuarios.id, v.id)) : eq(t.usuarios.email, v.login))
    .limit(1);
  if (dup) return { erros: { login: "Login já em uso" } };

  const permissoes: Permissoes = {
    demandas: v.p_demandas,
    alterarPrazos: v.p_alterarPrazos,
    obrigacoes: v.p_obrigacoes as Permissoes["obrigacoes"],
    empresas: v.p_empresas as Permissoes["empresas"],
    verHonorarios: v.p_verHonorarios,
    departamentos: v.p_departamentos as Permissoes["departamentos"],
    usuarios: v.p_usuarios,
    configuracoes: v.p_configuracoes,
    processos: v.p_processos as Permissoes["processos"],
    solicitacoes: v.p_solicitacoes as Permissoes["solicitacoes"],
    documentos: v.p_documentos as Permissoes["documentos"],
    relatorios: v.p_relatorios,
  };
  const valores = {
    nome: v.nome,
    email: v.login,
    papel: v.papel,
    tipo: v.tipo,
    podeDispensar: v.podeDispensar,
    ativo: v.ativo,
    permissoes,
    ...(v.senha ? { senhaHash: await bcrypt.hash(v.senha, 12) } : {}),
  };
  // horário de acesso
  const dias = form.getAll("acessoDias").map(Number).filter((d) => d >= 0 && d <= 6);
  const hIni = String(form.get("acessoInicio") ?? ""), hFim = String(form.get("acessoFim") ?? "");
  const hora = (h: string) => (/^\d{2}:\d{2}$/.test(h) ? `${h}:00` : null);
  const janela = {
    acessoDias: dias.length && dias.length < 7 ? [...new Set(dias)].sort().join(",") : null,
    acessoInicio: hora(hIni) && hora(hFim) ? hora(hIni) : null,
    acessoFim: hora(hIni) && hora(hFim) ? hora(hFim) : null,
  };
  const tirar2fa = form.get("remover2fa") === "on";
  const remover2fa = tirar2fa ? { totpAtivo: false, totpSegredo: null } : {};

  let uid = v.id;
  if (v.id) {
    await db.update(t.usuarios).set({ ...valores, ...janela, ...remover2fa }).where(and(eq(t.usuarios.id, v.id), eq(t.usuarios.escritorioId, s.escritorioId)));
    if (tirar2fa) await registrarLog({ escritorioId: s.escritorioId, usuarioId: v.id, login: v.login, acao: "2fa_desativado", detalhe: `pelo administrador ${s.nome}` });
  } else {
    const [cfg] = await db.select({ min: t.configuracoes.expedienteMinutos }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1);
    const [r] = await db.insert(t.usuarios).values({ ...valores, ...janela, minutosUteisDia: cfg?.min ?? 480, senhaHash: valores.senhaHash!, escritorioId: s.escritorioId });
    uid = (r as unknown as { insertId: number }).insertId;
  }
  // filtros forçados
  const restricoes = [
    ...form.getAll("r_departamento").map((x) => ({ tipo: "departamento" as const, valor: String(Number(x)) })),
    ...form.getAll("r_grupo").map((x) => ({ tipo: "grupo" as const, valor: String(x).slice(0, 80) })),
    ...form.getAll("r_tag").map((x) => ({ tipo: "tag" as const, valor: String(Number(x)) })),
  ].filter((r) => r.valor && r.valor !== "0");
  await db.delete(t.usuarioRestricoes).where(eq(t.usuarioRestricoes.usuarioId, uid!));
  if (restricoes.length) await db.insert(t.usuarioRestricoes).values(restricoes.map((r) => ({ ...r, usuarioId: uid! })));
  revalidatePath("/usuarios");
  redirect("/usuarios");
}

/** Passa todas as responsabilidades (empresas e demandas pendentes) de um usuário para outro. */
export async function transferirResponsabilidades(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.usuarios);
  const de = Number(form.get("de"));
  const para = Number(form.get("para"));
  if (!de || !para || de === para) return { msg: "Escolha dois usuários diferentes." };
  const doEscritorio = await db
    .select({ id: t.usuarios.id })
    .from(t.usuarios)
    .where(and(eq(t.usuarios.escritorioId, s.escritorioId)));
  const ids = new Set(doEscritorio.map((u) => u.id));
  if (!ids.has(de) || !ids.has(para)) return { msg: "Usuário inválido." };

  const [r1] = await db.update(t.empresaResponsaveis).set({ usuarioId: para }).where(eq(t.empresaResponsaveis.usuarioId, de));
  const [r2] = await db
    .update(t.demandas)
    .set({ responsavelId: para })
    .where(and(eq(t.demandas.responsavelId, de), inArray(t.demandas.status, ["pendente", "justificada"]), eq(t.demandas.escritorioId, s.escritorioId)));
  await db.update(t.departamentos).set({ responsavelPadraoId: para }).where(and(eq(t.departamentos.responsavelPadraoId, de), eq(t.departamentos.escritorioId, s.escritorioId)));
  revalidatePath("/usuarios");
  const n1 = (r1 as unknown as { affectedRows: number }).affectedRows;
  const n2 = (r2 as unknown as { affectedRows: number }).affectedRows;
  return { ok: true, msg: `Transferidas ${n1} responsabilidade(s) de empresa e ${n2} demanda(s) pendente(s).` };
}

const senhaSchema = z
  .object({
    atual: z.string().min(1, "Informe a senha atual"),
    nova: z.string().min(8, "Mínimo 8 caracteres").max(100),
    confirma: z.string(),
  })
  .refine((v) => v.nova === v.confirma, { message: "As senhas não conferem", path: ["confirma"] });

export async function alterarMinhaSenha(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirSessao();
  const p = senhaSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: errosDe(p.error) };
  const [u] = await db.select({ hash: t.usuarios.senhaHash }).from(t.usuarios).where(eq(t.usuarios.id, s.userId)).limit(1);
  if (!u || !(await bcrypt.compare(p.data.atual, u.hash))) return { erros: { atual: "Senha atual incorreta" } };
  if (p.data.nova.toLowerCase() === "admin") return { erros: { nova: "Escolha uma senha diferente de admin" } };
  await db.update(t.usuarios).set({ senhaHash: await bcrypt.hash(p.data.nova, 12) }).where(eq(t.usuarios.id, s.userId));
  await registrarLog({ escritorioId: s.escritorioId, usuarioId: s.userId, login: s.nome, acao: "senha_alterada" });
  return { ok: true, msg: "Senha alterada." };
}

/** Copia tipo, permissões, dispensa, filtros forçados e horário de um usuário para outro. */
export async function copiarPermissoes(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.usuarios);
  const de = Number(form.get("de")), para = Number(form.get("para"));
  if (!de || !para || de === para) return { msg: "Escolha o usuário de origem." };
  const us = await db.select().from(t.usuarios).where(and(inArray(t.usuarios.id, [de, para]), eq(t.usuarios.escritorioId, s.escritorioId)));
  const origem = us.find((u) => u.id === de), destino = us.find((u) => u.id === para);
  if (!origem || !destino) return { msg: "Usuário não encontrado." };
  if (destino.papel === "admin") return { msg: "O destino é administrador: ele já tem todas as permissões." };
  await db
    .update(t.usuarios)
    .set({ tipo: origem.tipo, permissoes: origem.permissoes, podeDispensar: origem.podeDispensar === "massa" && origem.papel === "admin" ? "sim" : origem.podeDispensar, acessoDias: origem.acessoDias, acessoInicio: origem.acessoInicio, acessoFim: origem.acessoFim })
    .where(eq(t.usuarios.id, para));
  const rs = await db.select().from(t.usuarioRestricoes).where(eq(t.usuarioRestricoes.usuarioId, de));
  await db.delete(t.usuarioRestricoes).where(eq(t.usuarioRestricoes.usuarioId, para));
  if (rs.length) await db.insert(t.usuarioRestricoes).values(rs.map((r) => ({ ...r, usuarioId: para })));
  await registrarLog({ escritorioId: s.escritorioId, usuarioId: para, login: destino.email, acao: "permissoes_copiadas", detalhe: `de ${origem.nome}, por ${s.nome}` });
  revalidatePath(`/usuarios/${para}`);
  return { ok: true, msg: `Permissões de ${origem.nome} copiadas.` };
}
