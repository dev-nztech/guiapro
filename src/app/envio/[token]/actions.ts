"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { empresaDoLink, receberArquivos } from "@/lib/docs-servico";
import { sessaoPortal } from "@/data/portal";
import { arquivosDoForm } from "@/lib/solicitacoes-servico";

export type Estado = { ok?: boolean; msg?: string } | null;

/** Envio de documento cobrado: pelo link público (token) ou pelo portal logado. */
export async function enviarDocumento(_p: Estado, form: FormData): Promise<Estado> {
  const token = String(form.get("token") ?? "");
  let alvo: { empresaId: number; escritorioId: number; contatoId: number | null } | null = null;
  if (token) {
    const l = await empresaDoLink(token);
    if (l) alvo = { empresaId: l.empresaId, escritorioId: l.escritorioId, contatoId: null };
  } else {
    const p = await sessaoPortal();
    if (p) alvo = { empresaId: p.empresaId, escritorioId: p.escritorioId, contatoId: p.contatoId };
  }
  if (!alvo) return { msg: "Link expirado ou inválido. Peça um novo ao escritório." };
  const cobrancaId = Number(form.get("cobrancaId"));
  const [c] = await db
    .select({ id: t.docCobrancas.id })
    .from(t.docCobrancas)
    .where(
      and(
        eq(t.docCobrancas.id, cobrancaId),
        eq(t.docCobrancas.empresaId, alvo.empresaId),
        eq(t.docCobrancas.escritorioId, alvo.escritorioId),
        inArray(t.docCobrancas.status, ["pendente", "recusado"]),
      ),
    );
  if (!c) return { msg: "Este documento não está mais pendente." };
  const { arquivos, erro } = await arquivosDoForm(form);
  if (erro) return { msg: erro };
  if (!arquivos.length) return { msg: "Escolha o arquivo." };
  await receberArquivos(c.id, arquivos, { contatoId: alvo.contatoId });
  revalidatePath(token ? `/envio/${token}` : "/portal/enviar");
  return { ok: true, msg: "Recebido, obrigado!" };
}
