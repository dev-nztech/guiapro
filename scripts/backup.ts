// Rotina: backup diário. Cron: todo dia 23:00.
// Grava em BACKUP_DIR (padrão /backups):
//   banco-AAAA-MM-DD_HHMM.sql.gz     dump completo (estrutura + dados), restaurável com mysql
//   anexos-AAAA-MM-DD_HHMM.zip       todos os arquivos de FILES_DIR (guias, documentos, logos…)
// e apaga os backups com mais de BACKUP_DIAS dias (padrão 14). Também limpa o histórico de rotinas (90 dias).
import "./_env";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { dumpSql, listarArquivosDisco } from "../src/lib/backup";
import { executarRotina, limparHistoricoRotinas } from "../src/lib/rotinas";
import { gerarZip } from "../src/lib/zip";

const dir = process.env.BACKUP_DIR || "/backups";
const dias = Math.max(1, Number(process.env.BACKUP_DIAS) || 14);
const carimbo = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16).replace(" ", "_").replace(":", "");

/** grava em .parcial e só renomeia no fim: um backup interrompido nunca parece completo */
async function gravar(nome: string, fonte: AsyncIterable<string | Uint8Array>, gzip: boolean) {
  const final = path.join(dir, nome);
  const tmp = `${final}.parcial`;
  const etapas = [Readable.from(fonte), ...(gzip ? [createGzip({ level: 6 })] : []), createWriteStream(tmp)] as const;
  await pipeline(...(etapas as unknown as [Readable, NodeJS.WritableStream]));
  await rename(tmp, final);
  return (await stat(final)).size;
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

executarRotina("backup", async () => {
  await mkdir(dir, { recursive: true });
  const tamBanco = await gravar(`banco-${carimbo}.sql.gz`, dumpSql(), true);
  const arquivos = await listarArquivosDisco();
  const tamAnexos = await gravar(`anexos-${carimbo}.zip`, gerarZip(arquivos.map((a) => ({ nome: a.rel, caminho: a.abs, mtime: a.mtime }))), false);
  // retenção
  const limite = Date.now() - dias * 86_400_000;
  let apagados = 0;
  for (const f of await readdir(dir)) {
    if (!/^(banco|anexos)-\d{4}-\d{2}-\d{2}_\d{4}\.(sql\.gz|zip)(\.parcial)?$/.test(f)) continue;
    const p = path.join(dir, f);
    if ((await stat(p)).mtimeMs < limite) { await unlink(p); apagados++; }
  }
  await limparHistoricoRotinas(90);
  return `banco ${mb(tamBanco)}, anexos ${mb(tamAnexos)} (${arquivos.length} arquivo(s)) em ${dir}; ${apagados} backup(s) antigo(s) apagado(s)`;
});
