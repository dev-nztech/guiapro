// OCR de PDF escaneado: usa pdftoppm (poppler) + tesseract, se existirem no servidor.
// No Docker: apt-get install poppler-utils tesseract-ocr tesseract-ocr-por.
// Variáveis opcionais: OCR_PDFTOPPM e OCR_TESSERACT (caminhos), OCR_IDIOMA (padrão "por").
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
let disponivel: boolean | null = null;

export async function ocrDisponivel(): Promise<boolean> {
  if (disponivel !== null) return disponivel;
  try {
    await exec(process.env.OCR_TESSERACT || "tesseract", ["--version"], { timeout: 10_000 });
    await exec(process.env.OCR_PDFTOPPM || "pdftoppm", ["-v"], { timeout: 10_000 });
    disponivel = true;
  } catch {
    disponivel = false;
  }
  return disponivel;
}

/** Texto das primeiras páginas de um PDF imagem. Devolve "" se o OCR não estiver instalado. */
export async function ocrPdf(pdf: Buffer, maxPaginas = 3): Promise<string> {
  if (!(await ocrDisponivel())) return "";
  const dir = await mkdtemp(path.join(tmpdir(), "ocr-"));
  try {
    const entrada = path.join(dir, "guia.pdf");
    await writeFile(entrada, pdf);
    await exec(process.env.OCR_PDFTOPPM || "pdftoppm", ["-r", "250", "-gray", "-png", "-f", "1", "-l", String(maxPaginas), entrada, path.join(dir, "p")], { timeout: 120_000 });
    const imagens = (await readdir(dir)).filter((f) => f.endsWith(".png")).sort();
    let texto = "";
    for (const img of imagens) {
      const { stdout } = await exec(process.env.OCR_TESSERACT || "tesseract", [path.join(dir, img), "stdout", "-l", process.env.OCR_IDIOMA || "por", "--psm", "6"], { timeout: 120_000, maxBuffer: 10 * 1024 * 1024 });
      texto += `${stdout}\n\n`;
    }
    return texto.trim();
  } catch {
    return "";
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
