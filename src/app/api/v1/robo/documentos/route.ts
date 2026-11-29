import { autenticarApi, erroApi, json } from "@/lib/api-token";
import { processarDocumentoRobo } from "@/lib/robo-documentos";

/** e-Contínuo: o agente envia um PDF (multipart, campo "arquivo"; opcional "agente" = nome do computador). */
export async function POST(req: Request) {
  const ctx = await autenticarApi(req, "escrita");
  if (ctx instanceof Response) return ctx;
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erroApi(400, "Envie multipart/form-data com o campo arquivo.");
  }
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || !arquivo.size) return erroApi(400, "Campo arquivo ausente ou vazio.");
  if (arquivo.size > 30 * 1024 * 1024) return erroApi(413, "Arquivo acima de 30 MB.");
  const agente = typeof form.get("agente") === "string" ? String(form.get("agente")) : null;
  try {
    return json(await processarDocumentoRobo(ctx.escritorioId, arquivo, agente));
  } catch (e) {
    return erroApi(500, `Falha ao processar: ${(e as Error).message.slice(0, 200)}`);
  }
}
