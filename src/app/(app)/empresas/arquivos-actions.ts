"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { removerArquivo, salvarArquivo, validarArquivo } from "@/lib/arquivos";

export type Estado = { ok?: boolean; msg?: string } | null;

export async function enviarArquivoEmpresa(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const empresaId = Number(form.get("empresaId"));
  const [emp] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!emp) return { msg: "Empresa não encontrada." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { msg: "Escolha o arquivo." };
  const erro = await validarArquivo(arquivo);
  if (erro) return { msg: erro };
  let departamentoId = Number(form.get("departamentoId")) || null;
  if (departamentoId) {
    const [d] = await db.select({ id: t.departamentos.id }).from(t.departamentos).where(and(eq(t.departamentos.id, departamentoId), eq(t.departamentos.escritorioId, s.escritorioId)));
    if (!d) departamentoId = null;
  }
  const rel = await salvarArquivo(arquivo);
  await db.insert(t.empresaArquivos).values({
    empresaId,
    departamentoId,
    descricao: String(form.get("descricao") ?? "").trim().slice(0, 200) || null,
    arquivoPath: rel,
    nomeOriginal: arquivo.name.slice(0, 255),
    mime: arquivo.type,
    tamanhoBytes: arquivo.size,
    enviadoPor: s.userId,
  });
  revalidatePath(`/empresas/${empresaId}`);
  return { ok: true, msg: "Arquivo salvo." };
}

export async function excluirArquivoEmpresa(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const id = Number(form.get("id"));
  const [a] = await db
    .select({ id: t.empresaArquivos.id, caminho: t.empresaArquivos.arquivoPath, empresaId: t.empresaArquivos.empresaId })
    .from(t.empresaArquivos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaArquivos.empresaId))
    .where(and(eq(t.empresaArquivos.id, id), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!a) return { msg: "Arquivo não encontrado." };
  await db.delete(t.empresaArquivos).where(eq(t.empresaArquivos.id, a.id));
  await removerArquivo(a.caminho);
  revalidatePath(`/empresas/${a.empresaId}`);
  return { ok: true, msg: "Arquivo excluído." };
}
