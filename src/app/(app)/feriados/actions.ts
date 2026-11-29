"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { importarFeriadosNacionais } from "@/lib/feriados";

export type Estado = { ok?: boolean; msg?: string; erros?: Record<string, string> } | null;

const feriadoSchema = z
  .object({
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
    abrangencia: z.enum(["estadual", "municipal", "nacional"]),
    uf: z.string().trim().toUpperCase().max(2).optional(),
    municipioIbge: z.string().trim().max(7).optional(),
    descricao: z.string().trim().min(2, "Informe a descrição").max(120),
  })
  .superRefine((v, ctx) => {
    if (v.abrangencia === "estadual" && !/^[A-Z]{2}$/.test(v.uf ?? "")) ctx.addIssue({ code: "custom", path: ["uf"], message: "Informe a UF" });
    if (v.abrangencia === "municipal" && !/^\d{7}$/.test(v.municipioIbge ?? ""))
      ctx.addIssue({ code: "custom", path: ["municipioIbge"], message: "Código IBGE com 7 dígitos" });
  });

export async function adicionarFeriado(_p: Estado, form: FormData): Promise<Estado> {
  await exigirPermissao((p) => p.configuracoes);
  const p = feriadoSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { erros: Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const v = p.data;
  try {
    await db.insert(t.feriados).values({
      data: v.data,
      abrangencia: v.abrangencia,
      uf: v.abrangencia === "nacional" ? "" : (v.uf ?? ""),
      municipioIbge: v.abrangencia === "municipal" ? v.municipioIbge! : "",
      descricao: v.descricao,
    });
  } catch (e) {
    if (String((e as Error).message).includes("Duplicate")) return { msg: "Esse feriado já está cadastrado." };
    throw e;
  }
  revalidatePath("/feriados");
  return { ok: true, msg: "Feriado incluído. Vale para as próximas demandas geradas." };
}

export async function removerFeriado(id: number) {
  await exigirPermissao((p) => p.configuracoes);
  await db.delete(t.feriados).where(eq(t.feriados.id, id));
  revalidatePath("/feriados");
}

export async function importarNacionais(ano: number): Promise<Estado> {
  await exigirPermissao((p) => p.configuracoes);
  try {
    const n = await importarFeriadosNacionais(ano);
    revalidatePath("/feriados");
    return { ok: true, msg: `${n} feriado(s) nacional(is) de ${ano} importado(s).` };
  } catch (e) {
    return { msg: `Não foi possível importar: ${(e as Error).message}` };
  }
}
