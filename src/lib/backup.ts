import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { pool } from "@/db";
import { pastaArquivos } from "./arquivos";

export interface ArquivoDisco { rel: string; abs: string; bytes: number; mtime: Date }

/** Todos os arquivos dentro de FILES_DIR (caminho relativo com "/"). */
export async function listarArquivosDisco(): Promise<ArquivoDisco[]> {
  const base = path.resolve(pastaArquivos());
  const out: ArquivoDisco[] = [];
  const andar = async (dir: string, prof: number) => {
    if (prof > 8) return;
    let itens;
    try { itens = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const it of itens) {
      const abs = path.join(dir, it.name);
      if (it.isDirectory()) { if (!(prof === 0 && it.name === "_orfaos" && process.env.BACKUP_INCLUIR_ORFAOS !== "1")) await andar(abs, prof + 1); }
      else if (it.isFile()) {
        const st = await stat(abs);
        out.push({ rel: path.relative(base, abs).split(path.sep).join("/"), abs, bytes: st.size, mtime: st.mtime });
      }
    }
  };
  await andar(base, 0);
  return out;
}

/** Caminhos de arquivo citados em qualquer tabela com coluna arquivo_path. */
export async function caminhosReferenciados(): Promise<Set<string>> {
  const [cols] = await pool.query<import("mysql2").RowDataPacket[]>(
    "SELECT TABLE_NAME AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'arquivo_path'",
  );
  const refs = new Set<string>();
  for (const c of cols) {
    const [linhas] = await pool.query<import("mysql2").RowDataPacket[]>(`SELECT arquivo_path AS p FROM \`${String(c.t).replace(/`/g, "")}\``);
    for (const l of linhas) if (l.p) refs.add(String(l.p).replace(/\\/g, "/"));
  }
  return refs;
}

export async function usoBanco() {
  const [linhas] = await pool.query<import("mysql2").RowDataPacket[]>(
    "SELECT TABLE_NAME AS tabela, TABLE_ROWS AS linhas, DATA_LENGTH + INDEX_LENGTH AS bytes FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY bytes DESC",
  );
  return linhas.map((l) => ({ tabela: String(l.tabela), linhas: Number(l.linhas), bytes: Number(l.bytes) }));
}

function literal(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (Buffer.isBuffer(v)) return v.length ? `X'${v.toString("hex")}'` : "''";
  if (v instanceof Date) return pool.escape(v);
  if (typeof v === "object") return pool.escape(JSON.stringify(v)); // colunas JSON
  if (typeof v === "boolean") return v ? "1" : "0";
  return pool.escape(v);
}

/** Dump SQL completo do banco (estrutura + dados), em pedaços. */
export async function* dumpSql(): AsyncGenerator<string> {
  const [[{ banco }]] = (await pool.query("SELECT DATABASE() AS banco")) as unknown as [{ banco: string }[]];
  yield `-- Backup do banco ${banco} gerado em ${new Date().toISOString()} pelo sistema\n`;
  yield `-- Restaurar: mysql -u USUARIO -p ${banco} < este_arquivo.sql\n`;
  yield "SET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS = 0;\nSET UNIQUE_CHECKS = 0;\n\n";
  const [tabelas] = await pool.query<import("mysql2").RowDataPacket[]>("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME");
  for (const { t: nome } of tabelas) {
    const tn = `\`${String(nome).replace(/`/g, "")}\``;
    const [[criar]] = (await pool.query(`SHOW CREATE TABLE ${tn}`)) as unknown as [Record<string, string>[]];
    yield `DROP TABLE IF EXISTS ${tn};\n${criar["Create Table"]};\n\n`;
    const LOTE = 500;
    for (let off = 0; ; off += LOTE) {
      const [linhas] = await pool.query<import("mysql2").RowDataPacket[]>({ sql: `SELECT * FROM ${tn} LIMIT ${LOTE} OFFSET ${off}`, dateStrings: true });
      if (!linhas.length) break;
      const cols = Object.keys(linhas[0]).map((c) => `\`${c}\``).join(", ");
      yield `INSERT INTO ${tn} (${cols}) VALUES\n${linhas.map((l) => `(${Object.values(l).map(literal).join(", ")})`).join(",\n")};\n`;
      if (linhas.length < LOTE) break;
    }
    yield "\n";
  }
  yield "SET FOREIGN_KEY_CHECKS = 1;\nSET UNIQUE_CHECKS = 1;\n";
}
