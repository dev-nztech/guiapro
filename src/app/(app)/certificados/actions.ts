"use server";
import { ipDoCliente } from "@/lib/ip";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { hojeSP } from "@/data/comunicados";
import { headers } from "next/headers";
import { ehPfx, lerCertificadoPfx, lerCertificadoPublico, type DadosCertificado } from "@/lib/certificados";
import { avisarCertificados, relatorioCertificadosAdmins } from "@/lib/certificados-servico";
import { cifrar, decifrar } from "@/lib/cifra";
import { ErroPfx } from "@/lib/pkcs12";
import type { Sessao } from "@/data/sessao";
import { tiposCertificado } from "@/db/schema";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string>; lido?: DadosCertificado & { empresaId: number | null } } | null;

const LIMITE_ARQUIVO = 100 * 1024;

/** Quem pode baixar o .pfx e ver a senha: administradores e quem tem permissão de configurações. */
const podeCofre = (s: Sessao) => s.papel === "admin" || s.perm.configuracoes;

async function registrarAcesso(certificadoId: number, usuarioId: number, acao: (typeof t.acoesCertAcesso)[number]) {
  const h = await headers();
  const ip = ipDoCliente(h);
  await db.insert(t.certificadoAcessos).values({ certificadoId, usuarioId, acao, ip });
}

/** Lê o arquivo enviado (pfx com senha ou cer). Devolve os dados ou a mensagem de erro. */
async function lerArquivo(f: File, senha: string): Promise<{ dados?: DadosCertificado; buf?: Buffer; tipo?: "pfx" | "cer"; erro?: string; erroSenha?: boolean }> {
  if (f.size > LIMITE_ARQUIVO) return { erro: "Arquivo grande demais para um certificado (máx. 100 KB)." };
  const buf = Buffer.from(await f.arrayBuffer());
  if (ehPfx(f.name)) {
    try {
      return { dados: lerCertificadoPfx(buf, senha), buf, tipo: "pfx" };
    } catch (e) {
      if (e instanceof ErroPfx) return { erro: e.message, erroSenha: e.codigo === "senha" };
      return { erro: (e as Error).message };
    }
  }
  try {
    return { dados: lerCertificadoPublico(buf), buf, tipo: "cer" };
  } catch (e) {
    return { erro: (e as Error).message };
  }
}

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
const schema = z.object({
  titular: z.string().trim().min(3, "Informe o titular").max(200),
  documento: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => v === "" || v.length === 11 || v.length === 14, "CNPJ ou CPF inválido").transform((v) => v || null),
  tipo: z.enum(tiposCertificado),
  emissora: z.string().trim().max(120).transform((v) => v || null),
  numeroSerie: z.string().trim().max(80).transform((v) => v || null),
  validoDe: z.union([dataIso, z.literal("")]).transform((v) => v || null),
  validoAte: dataIso,
  empresaId: z.coerce.number().int().nonnegative().transform((v) => v || null),
  responsavelId: z.coerce.number().int().nonnegative().transform((v) => v || null),
  observacoes: z.string().trim().max(2000).transform((v) => v || null),
});

function atualizar() {
  revalidatePath("/certificados");
  revalidatePath("/painel");
}

export async function salvarCertificado(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const id = Number(form.get("id")) || null;
  const p = schema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const v = { ...p.data, avisarCliente: form.get("avisarCliente") === "on" };
  if (v.validoDe && v.validoDe > v.validoAte) return { erros: { validoAte: "O fim da validade deve ser depois do início." } };
  if (v.empresaId) {
    const [e] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, v.empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
    if (!e) v.empresaId = null;
  }
  if (v.responsavelId) {
    const [u] = await db.select({ id: t.usuarios.id }).from(t.usuarios).where(and(eq(t.usuarios.id, v.responsavelId), eq(t.usuarios.escritorioId, s.escritorioId)));
    if (!u) v.responsavelId = null;
  }
  // arquivo do certificado (opcional): guardado cifrado; a senha só se o usuário pediu
  const f = form.get("arquivo");
  const senha = String(form.get("senhaPfx") ?? "");
  let arquivo: { arquivoCifrado: string | null; arquivoNome: string | null; arquivoTipo: "pfx" | "cer" | null; senhaCifrada: string | null } | null = null;
  if (f instanceof File && f.size > 0) {
    const r = await lerArquivo(f, senha);
    if (r.erro) return { erros: r.erroSenha ? { senhaPfx: r.erro } : { arquivo: r.erro } };
    if (r.dados!.validoAte !== v.validoAte) return { erros: { validoAte: `A validade do arquivo é ${r.dados!.validoAte.split("-").reverse().join("/")}. Use "Ler certificado" para preencher.` } };
    arquivo = {
      arquivoCifrado: cifrar(r.buf!.toString("base64")),
      arquivoNome: f.name.slice(0, 200),
      arquivoTipo: r.tipo!,
      senhaCifrada: r.tipo === "pfx" && form.get("guardarSenha") === "on" ? cifrar(senha) : null,
    };
  } else if (id && form.get("removerArquivo") === "on") {
    arquivo = { arquivoCifrado: null, arquivoNome: null, arquivoTipo: null, senhaCifrada: null };
  }
  let certId = id;
  if (id) {
    const [c] = await db.select({ validoAte: t.certificados.validoAte }).from(t.certificados).where(and(eq(t.certificados.id, id), eq(t.certificados.escritorioId, s.escritorioId)));
    if (!c) return { msg: "Certificado não encontrado." };
    // nova validade = começa de novo a sequência de avisos
    const reinicia = c.validoAte !== v.validoAte ? { ultimoAvisoEm: null, ultimoAvisoDias: null } : {};
    await db.update(t.certificados).set({ ...v, ...reinicia, ...(arquivo ?? {}) }).where(eq(t.certificados.id, id));
  } else {
    const [r] = await db.insert(t.certificados).values({ ...v, ...(arquivo ?? {}), escritorioId: s.escritorioId });
    certId = (r as unknown as { insertId: number }).insertId;
  }
  if (arquivo && certId) await registrarAcesso(certId, s.userId, arquivo.arquivoCifrado ? "enviou_arquivo" : "removeu_arquivo");
  atualizar();
  const extra = arquivo?.arquivoCifrado ? ` Arquivo ${arquivo.arquivoTipo === "pfx" ? ".pfx" : ".cer"} guardado com criptografia${arquivo.senhaCifrada ? ", com a senha" : ""}.` : "";
  return { ok: true, msg: (id ? "Certificado salvo." : "Certificado cadastrado.") + extra };
}

/** Lê o .pfx (com a senha) ou o .cer e devolve os dados para preencher o formulário (não grava nada). */
export async function lerArquivoCertificado(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const f = form.get("arquivo");
  if (!(f instanceof File) || f.size === 0) return { msg: "Escolha o arquivo do certificado." };
  const senha = String(form.get("senhaPfx") ?? "");
  if (ehPfx(f.name) && !senha) return { msg: "Informe a senha do certificado .pfx." };
  const r = await lerArquivo(f, senha);
  if (r.erro) return { msg: r.erro };
  const dados = r.dados!;
  let empresaId: number | null = null;
  if (dados.documento) {
    const [e] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), eq(t.empresas.cnpjCpf, dados.documento)));
    empresaId = e?.id ?? null;
  }
  return { ok: true, msg: `Certificado lido${empresaId ? " e empresa encontrada pelo documento" : ""}. Confira os dados e clique em Cadastrar.`, lido: { ...dados, empresaId } };
}

/** Mostra a senha guardada do .pfx (administradores), com registro do acesso. */
export async function verSenhaCertificado(id: number): Promise<{ senha?: string; erro?: string }> {
  const s = await exigirPermissao((p) => p.empresas >= 1);
  if (!podeCofre(s)) return { erro: "Só administradores podem ver a senha do certificado." };
  const [c] = await db.select({ senha: t.certificados.senhaCifrada }).from(t.certificados).where(and(eq(t.certificados.id, id), eq(t.certificados.escritorioId, s.escritorioId)));
  if (!c?.senha) return { erro: "A senha deste certificado não foi guardada." };
  await registrarAcesso(id, s.userId, "viu_senha");
  try {
    return { senha: decifrar(c.senha) };
  } catch {
    return { erro: "Não consegui decifrar a senha (a CHAVE_CIFRA do servidor mudou?)." };
  }
}

/** Configuração do relatório diário de certificados aos administradores. */
export async function salvarRelatorioCert(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const dias = Math.max(0, Math.min(60, Number(form.get("dias")) || 5));
  await db.update(t.configuracoes).set({ certRelatorioAdmin: form.get("ativo") === "on", certRelatorioDias: dias }).where(eq(t.configuracoes.escritorioId, s.escritorioId));
  atualizar();
  return { ok: true, msg: "Relatório diário salvo." };
}

/** Envia agora o relatório aos administradores (mesmo que já tenha saído hoje). */
export async function enviarRelatorioCertAgora(): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const r = await relatorioCertificadosAdmins(s.escritorioId, hojeSP(), { forcar: true });
  return { ok: !r.aviso, msg: r.aviso ?? `Relatório enviado a ${r.destinatarios} administrador(es): ${r.certificados} certificado(s).` };
}

export async function acaoCertificado(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const id = Number(form.get("id"));
  const acao = String(form.get("acao"));
  const onde = and(eq(t.certificados.id, id), eq(t.certificados.escritorioId, s.escritorioId));
  if (acao === "renovado") await db.update(t.certificados).set({ renovado: true }).where(onde);
  else if (acao === "reativar") await db.update(t.certificados).set({ renovado: false }).where(onde);
  else if (acao === "excluir") await db.delete(t.certificados).where(onde);
  else return { msg: "Ação inválida." };
  atualizar();
  return { ok: true, msg: acao === "renovado" ? "Marcado como renovado (sai dos alertas). Cadastre o certificado novo." : acao === "reativar" ? "Voltou para os alertas." : "Certificado excluído." };
}

export async function enviarAvisosCertificados(): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const r = await avisarCertificados(s.escritorioId, hojeSP());
  atualizar();
  return { ok: !r.aviso, msg: r.aviso ?? `${r.avisos} aviso(s) enviado(s).` };
}
