"use server";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { limparCacheMicrosoft, testarCredenciaisMicrosoft } from "@/data/login-microsoft";
import { cifrar, decifrar } from "@/lib/cifra";
import { ehGuid } from "@/lib/login-microsoft";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string> } | null;
type Modo = "desligado" | "cadastrados" | "automatico";

/** Lê e valida o formulário. Segredo em branco = mantém o salvo. */
async function lerFormulario(escritorioId: number, form: FormData) {
  const tenantId = String(form.get("tenantId") ?? "").trim().toLowerCase();
  const clientId = String(form.get("clientId") ?? "").trim().toLowerCase();
  const segredoDigitado = String(form.get("segredo") ?? "").trim();
  const vence = String(form.get("segredoVence") ?? "").trim();
  const modo = String(form.get("modo") ?? "desligado") as Modo;
  const erros: Record<string, string> = {};
  if (!ehGuid(tenantId)) erros.tenantId = "Use o ID do diretório (locatário), no formato 00000000-0000-0000-0000-000000000000";
  if (!ehGuid(clientId)) erros.clientId = "Use o ID do aplicativo (cliente), no formato 00000000-0000-0000-0000-000000000000";
  if (vence && !/^\d{4}-\d{2}-\d{2}$/.test(vence)) erros.segredoVence = "Data inválida";
  if (!["desligado", "cadastrados", "automatico"].includes(modo)) erros.modo = "Escolha uma opção";
  let segredo = segredoDigitado;
  if (!segredo) {
    const [salvo] = await db.select({ c: t.microsoft365.segredoCifrado }).from(t.microsoft365).where(eq(t.microsoft365.escritorioId, escritorioId)).limit(1);
    try {
      segredo = salvo ? decifrar(salvo.c) : "";
    } catch {
      segredo = "";
    }
    if (!segredo) erros.segredo = "Informe o valor do segredo do cliente";
  } else if (segredo.length < 10 || ehGuid(segredo)) {
    erros.segredo = "Isto parece o \"ID do segredo\". Cole o VALOR do segredo (aparece só na hora em que é criado)";
  }
  return { tenantId, clientId, segredo, segredoNovo: Boolean(segredoDigitado), vence: vence || null, modo, erros };
}

export async function salvarMicrosoft365(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const f = await lerFormulario(s.escritorioId, form);
  if (Object.keys(f.erros).length) return { erros: f.erros };
  // o login decide o escritório pelo locatário: um locatário só pode estar em um escritório
  const [outro] = await db.select({ id: t.microsoft365.escritorioId }).from(t.microsoft365)
    .where(and(sql`LOWER(${t.microsoft365.tenantId}) = ${f.tenantId}`, ne(t.microsoft365.escritorioId, s.escritorioId))).limit(1);
  if (outro) return { erros: { tenantId: "Este locatário já está ligado a outro escritório" } };

  const teste = await testarCredenciaisMicrosoft(f);
  const valores = {
    tenantId: f.tenantId,
    clientId: f.clientId,
    segredoCifrado: cifrar(f.segredo),
    segredoFinal: f.segredo.slice(-4),
    segredoVence: f.vence,
    modo: f.modo,
    testadoEm: teste.ok ? new Date() : null,
    atualizadoPor: s.userId,
  };
  await db.insert(t.microsoft365).values({ escritorioId: s.escritorioId, ...valores }).onDuplicateKeyUpdate({ set: valores });
  limparCacheMicrosoft();
  revalidatePath("/microsoft365");
  if (!teste.ok) return { msg: `Salvo, mas a conexão falhou: ${teste.erro}` };
  return { ok: true, msg: f.modo === "desligado" ? "Salvo e conectado. O login com Microsoft está desligado." : "Salvo e conectado. O botão \"Entrar com Microsoft\" já aparece na tela de login." };
}

/** Testa o que está no formulário (segredo em branco = o salvo), sem salvar. */
export async function testarMicrosoft365(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const f = await lerFormulario(s.escritorioId, form);
  delete f.erros.modo;
  delete f.erros.segredoVence;
  if (Object.keys(f.erros).length) return { erros: f.erros };
  const r = await testarCredenciaisMicrosoft(f);
  if (!r.ok) return { msg: r.erro };
  // marca o teste se as credenciais são as salvas
  if (!f.segredoNovo) {
    await db.update(t.microsoft365).set({ testadoEm: new Date() })
      .where(and(eq(t.microsoft365.escritorioId, s.escritorioId), eq(t.microsoft365.tenantId, f.tenantId), eq(t.microsoft365.clientId, f.clientId)));
    revalidatePath("/microsoft365");
  }
  return { ok: true, msg: "Conexão com a Microsoft funcionando." };
}

export async function removerMicrosoft365(_p: Estado, _f: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  await db.delete(t.microsoft365).where(eq(t.microsoft365.escritorioId, s.escritorioId));
  limparCacheMicrosoft();
  revalidatePath("/microsoft365");
  return { ok: true, msg: "Integração removida: o login com Microsoft não aparece mais. O login por senha continua." };
}
