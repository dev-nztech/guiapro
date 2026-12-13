"use server";
import { mkdir, rename } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { verificarInstalacao } from "@/data/instalacao";
import { exigirPermissao } from "@/data/sessao";
import { pastaArquivos } from "@/lib/arquivos";
import { caminhosReferenciados, listarArquivosDisco } from "@/lib/backup";

export type Estado = { ok?: boolean; msg?: string } | null;
const PASTA_ORFAOS = "_orfaos";

/** Move para FILES_DIR/_orfaos/<data>/ os arquivos que nenhuma tabela cita. Não apaga nada. */
export async function moverOrfaos(): Promise<Estado> {
  const s = await exigirPermissao((p) => p.configuracoes);
  const { msg } = await verificarInstalacao(s);
  if (msg) return { msg };
  const [disco, refs] = await Promise.all([listarArquivosDisco(), caminhosReferenciados()]);
  const orfaos = disco.filter((a) => !refs.has(a.rel) && !a.rel.startsWith(`${PASTA_ORFAOS}/`));
  if (!orfaos.length) return { ok: true, msg: "Nenhum arquivo órfão." };
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const destino = path.join(pastaArquivos(), PASTA_ORFAOS, dia);
  let movidos = 0;
  for (const a of orfaos) {
    const novo = path.join(destino, a.rel);
    await mkdir(path.dirname(novo), { recursive: true });
    await rename(a.abs, novo);
    movidos++;
  }
  revalidatePath("/configuracoes/armazenamento");
  return { ok: true, msg: `${movidos} arquivo(s) movido(s) para ${PASTA_ORFAOS}/${dia}. Confira e apague a pasta quando quiser.` };
}
