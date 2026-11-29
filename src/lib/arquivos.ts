import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { conferirAssinatura } from "./assinatura-arquivo";

export const LIMITE_BYTES = 30 * 1024 * 1024;

const tiposPermitidos: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "application/zip": ".zip",
  "application/x-zip-compressed": ".zip",
  "application/xml": ".xml",
  "text/xml": ".xml",
  "text/plain": ".txt",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

export function pastaArquivos(): string {
  const dir = process.env.FILES_DIR;
  if (!dir) throw new Error("FILES_DIR não definido no .env.local.");
  return dir;
}

/** Tamanho, tipo e conteúdo (assinatura dos primeiros bytes). */
export async function validarArquivo(f: File): Promise<string | null> {
  if (f.size === 0) return "Arquivo vazio.";
  if (f.size > LIMITE_BYTES) return "O arquivo passa de 30 MB.";
  if (!tiposPermitidos[f.type]) return "Tipo não aceito. Use PDF, imagem, ZIP, XML, TXT, Word ou Excel.";
  return conferirAssinatura(new Uint8Array(await f.slice(0, 8192).arrayBuffer()), f.type);
}

/** Salva com nome aleatório em FILES_DIR/AAAA/MM/ e devolve o caminho relativo. */
export async function salvarArquivo(f: File): Promise<string> {
  const agora = new Date();
  const rel = path.join(
    String(agora.getFullYear()),
    String(agora.getMonth() + 1).padStart(2, "0"),
    randomBytes(16).toString("hex") + tiposPermitidos[f.type],
  );
  const abs = path.join(pastaArquivos(), rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, Buffer.from(await f.arrayBuffer()));
  return rel;
}

export function caminhoAbsoluto(rel: string): string {
  const base = path.resolve(pastaArquivos());
  const abs = path.resolve(base, rel);
  // com o separador: "/dados/arquivos-x" não passa por "/dados/arquivos"
  if (abs === base || !abs.startsWith(base + path.sep)) throw new Error("Caminho inválido.");
  return abs;
}

/** Apaga o arquivo do disco; ignora se já não existir. */
export async function removerArquivo(rel: string): Promise<void> {
  try {
    await unlink(caminhoAbsoluto(rel));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}
