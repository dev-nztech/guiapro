"use server";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string } | null;

/**
 * Copia desta empresa para as escolhidas: responsáveis por departamento e/ou as marcações dos contatos
 * (recebe guias, WhatsApp e departamentos) — nos contatos com o mesmo e-mail; os que faltam podem ser criados.
 */
export async function replicarMarcacoes(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const origem = Number(form.get("origem"));
  const destinos = [...new Set(form.getAll("destinos").map(Number).filter((x) => x && x !== origem))];
  const resp = form.get("responsaveis") === "on", cont = form.get("contatos") === "on", criar = form.get("criarContatos") === "on";
  if (!destinos.length) return { msg: "Escolha as empresas de destino." };
  if (!resp && !cont) return { msg: "Marque o que replicar." };
  const validas = (await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), inArray(t.empresas.id, [origem, ...destinos])))).map((e) => e.id);
  if (!validas.includes(origem)) return { msg: "Empresa de origem inválida." };
  const alvos = destinos.filter((d) => validas.includes(d));
  let nResp = 0, nCont = 0, nNovos = 0;
  if (resp) {
    const rs = await db.select().from(t.empresaResponsaveis).where(eq(t.empresaResponsaveis.empresaId, origem));
    for (const d of alvos) {
      await db.delete(t.empresaResponsaveis).where(eq(t.empresaResponsaveis.empresaId, d));
      if (rs.length) await db.insert(t.empresaResponsaveis).values(rs.map((r) => ({ ...r, empresaId: d })));
      nResp++;
    }
    await db.insert(t.empresaEventos).values(alvos.map((d) => ({ empresaId: d, usuarioId: s.userId, acao: "responsaveis" as const, detalhe: { replicado_de: origem } })));
  }
  if (cont) {
    const cs = await db.select().from(t.contatos).where(and(eq(t.contatos.empresaId, origem), sql`${t.contatos.email} IS NOT NULL`));
    const deps = cs.length ? await db.select().from(t.contatoDepartamentos).where(inArray(t.contatoDepartamentos.contatoId, cs.map((c) => c.id))) : [];
    for (const d of alvos) {
      for (const c of cs) {
        const [igual] = await db.select({ id: t.contatos.id }).from(t.contatos).where(and(eq(t.contatos.empresaId, d), sql`LOWER(${t.contatos.email}) = LOWER(${c.email})`, ne(t.contatos.id, c.id))).limit(1);
        let alvo = igual?.id;
        if (!alvo && criar) {
          const [r] = await db.insert(t.contatos).values({ empresaId: d, nome: c.nome, cargo: c.cargo, telefone: c.telefone, whatsapp: c.whatsapp, email: c.email, recebeGuias: c.recebeGuias, recebeWhatsapp: c.recebeWhatsapp });
          alvo = (r as unknown as { insertId: number }).insertId;
          nNovos++;
        } else if (alvo) {
          await db.update(t.contatos).set({ recebeGuias: c.recebeGuias, recebeWhatsapp: c.recebeWhatsapp }).where(eq(t.contatos.id, alvo));
          nCont++;
        }
        if (alvo) {
          await db.delete(t.contatoDepartamentos).where(eq(t.contatoDepartamentos.contatoId, alvo));
          const meus = deps.filter((x) => x.contatoId === c.id);
          if (meus.length) await db.insert(t.contatoDepartamentos).values(meus.map((x) => ({ contatoId: alvo!, departamentoId: x.departamentoId })));
        }
      }
    }
  }
  for (const d of alvos) revalidatePath(`/empresas/${d}`);
  return { ok: true, msg: `Replicado para ${alvos.length} empresa(s): ${resp ? `responsáveis em ${nResp}; ` : ""}${cont ? `${nCont} contato(s) atualizado(s), ${nNovos} criado(s)` : ""}.` };
}
