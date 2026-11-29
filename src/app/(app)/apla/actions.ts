"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";

export type Estado = { ok?: boolean; msg?: string } | null;

const centavos = (v: string) => {
  const limpo = v.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(limpo);
  return limpo && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

export async function salvarCustos(_p: Estado, form: FormData): Promise<Estado> {
  const s = await exigirPermissao((p) => p.verHonorarios && p.relatorios);
  const ids = form.getAll("u_id").map(Number);
  const custos = form.getAll("u_custo").map((v) => centavos(String(v)));
  const mins = form.getAll("u_min").map((v) => Math.min(1440, Math.max(0, Math.round(Number(v) || 0))));
  for (const [i, id] of ids.entries())
    await db
      .update(t.usuarios)
      .set({ custoMensalCentavos: custos[i], minutosUteisDia: mins[i] ?? 480 })
      .where(and(eq(t.usuarios.id, id), eq(t.usuarios.escritorioId, s.escritorioId)));
  revalidatePath("/apla");
  return { ok: true, msg: "Custos salvos." };
}
