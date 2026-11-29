// Modelos de e-mail editáveis em Configurações. Sem modelo salvo, vale o texto padrão.
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { aplicarModelo, modelosPadrao, type TipoModelo } from "./modelo-texto";

export { aplicarModelo, modelosPadrao, variaveisModelo, type TipoModelo } from "./modelo-texto";

export async function obterModelo(escritorioId: number, tipo: TipoModelo) {
  const [m] = await db
    .select({ assunto: t.modelosEmail.assunto, corpo: t.modelosEmail.corpo })
    .from(t.modelosEmail)
    .where(and(eq(t.modelosEmail.escritorioId, escritorioId), eq(t.modelosEmail.tipo, tipo)))
    .limit(1);
  return m ?? modelosPadrao[tipo];
}

export async function montarEmail(escritorioId: number, tipo: TipoModelo, vars: Record<string, string | null | undefined>) {
  const m = await obterModelo(escritorioId, tipo);
  return { assunto: aplicarModelo(m.assunto, vars).replace(/\s+/g, " "), texto: aplicarModelo(m.corpo, vars) };
}
