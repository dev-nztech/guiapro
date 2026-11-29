import { ipDoCliente } from "@/lib/ip";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { decifrar } from "@/lib/cifra";

export const dynamic = "force-dynamic";

/** Download do arquivo do certificado (.pfx/.cer), decifrado na hora. Só administradores; cada download fica registrado. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await exigirSessao();
  if (!(s.papel === "admin" || s.perm.configuracoes)) return new Response("Só administradores podem baixar o certificado.", { status: 403 });
  const id = Number((await params).id);
  const [c] = await db
    .select({ arquivo: t.certificados.arquivoCifrado, nome: t.certificados.arquivoNome, tipo: t.certificados.arquivoTipo })
    .from(t.certificados)
    .where(and(eq(t.certificados.id, id), eq(t.certificados.escritorioId, s.escritorioId)));
  if (!c?.arquivo) return new Response("Este certificado não tem arquivo guardado.", { status: 404 });
  let bytes: Buffer;
  try {
    bytes = Buffer.from(decifrar(c.arquivo), "base64");
  } catch {
    return new Response("Não consegui decifrar o arquivo (a CHAVE_CIFRA do servidor mudou?).", { status: 500 });
  }
  const ip = ipDoCliente(req.headers);
  await db.insert(t.certificadoAcessos).values({ certificadoId: id, usuarioId: s.userId, acao: "baixou_arquivo", ip });
  const nome = (c.nome ?? `certificado.${c.tipo ?? "pfx"}`).replace(/[^\w.\- ]/g, "_");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": c.tipo === "pfx" ? "application/x-pkcs12" : "application/pkix-cert",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
