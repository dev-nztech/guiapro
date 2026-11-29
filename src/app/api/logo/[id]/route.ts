import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { caminhoAbsoluto } from "@/lib/arquivos";

/** Logo do escritório (público: aparece no portal e na tela de login do cliente). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [cfg] = await db.select({ logo: t.configuracoes.logoPath }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, Number((await params).id))).limit(1);
  if (!cfg?.logo) return new Response("Sem logo", { status: 404 });
  try {
    const buf = await readFile(caminhoAbsoluto(cfg.logo));
    return new Response(buf, { headers: { "Content-Type": cfg.logo.endsWith(".png") ? "image/png" : "image/jpeg", "Cache-Control": "public, max-age=300" } });
  } catch {
    return new Response("Sem logo", { status: 404 });
  }
}
