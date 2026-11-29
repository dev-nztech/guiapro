"use server";
import { and, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { salvarArquivo, validarArquivo } from "@/lib/arquivos";

export type Estado = { ok?: boolean; msg?: string } | null;

export async function processoDoToken(token: string) {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const [p] = await db
    .select({ id: t.processos.id, nome: t.processos.nome, empresa: t.empresas.razaoSocial, escritorio: t.escritorios.nome, escritorioId: t.processos.escritorioId })
    .from(t.processos)
    .innerJoin(t.empresas, eq(t.empresas.id, t.processos.empresaId))
    .innerJoin(t.escritorios, eq(t.escritorios.id, t.processos.escritorioId))
    .where(and(eq(t.processos.docsToken, token), gt(t.processos.docsExpiraEm, new Date())));
  return p ?? null;
}

export async function enviarDocProcesso(_p: Estado, form: FormData): Promise<Estado> {
  const p = await processoDoToken(String(form.get("token") ?? ""));
  if (!p) return { msg: "Link expirado. Peça um novo ao escritório." };
  const docId = Number(form.get("docId"));
  const [d] = await db.select().from(t.processoDocs).where(and(eq(t.processoDocs.id, docId), eq(t.processoDocs.processoId, p.id)));
  if (!d || d.status === "dispensado") return { msg: "Documento não encontrado." };
  const arquivos = form.getAll("arquivos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  if (!arquivos.length) return { msg: "Escolha o arquivo." };
  for (const f of arquivos) {
    const erro = await validarArquivo(f);
    if (erro) return { msg: `${f.name}: ${erro}` };
  }
  for (const f of arquivos) {
    const rel = await salvarArquivo(f);
    await db.insert(t.processoAnexos).values({ processoId: p.id, processoDocId: d.id, arquivoPath: rel, nomeOriginal: f.name.slice(0, 255), mime: f.type, tamanhoBytes: f.size });
  }
  await db.update(t.processoDocs).set({ status: "recebido", recebidoEm: new Date() }).where(eq(t.processoDocs.id, d.id));
  await db.insert(t.processoEventos).values({ processoId: p.id, usuarioId: null, acao: "doc_recebido", detalhe: { documento: d.nome, arquivo: arquivos.map((f) => f.name).join(", ") } });
  revalidatePath(`/processos/${p.id}`);
  return { ok: true, msg: "Recebido. Obrigado!" };
}
