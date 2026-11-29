import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

function exigir(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável de ambiente ${nome} não definida (veja .env.example).`);
  return v;
}

// Reaproveita o pool entre recargas do `next dev`.
const globalParaDb = globalThis as unknown as { pool?: mysql.Pool; utcHook?: boolean };

const pool =
  globalParaDb.pool ??
  mysql.createPool({
    host: process.env.DATABASE_HOST ?? "127.0.0.1",
    port: Number(process.env.DATABASE_PORT ?? 3306),
    database: exigir("DATABASE_NAME"),
    user: exigir("DATABASE_USER"),
    password: process.env.DATABASE_PASSWORD ?? "",
    connectionLimit: 10,
    timezone: "Z", // timestamps em UTC
    dateStrings: ["DATE"], // DATE volta como "YYYY-MM-DD", sem fuso
    charset: "utf8mb4",
  });

// A conexão sempre em UTC: assim CURRENT_TIMESTAMP (padrão das colunas created_at/updated_at)
// grava em UTC, igual às datas que o app grava, e a leitura com timezone "Z" fica correta.
if (!globalParaDb.utcHook) {
  pool.pool.on("connection", (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
  globalParaDb.utcHook = true;
}

if (process.env.NODE_ENV !== "production") globalParaDb.pool = pool;

export const db = drizzle(pool, { schema, mode: "default" });
export { pool };
export * as t from "./schema";
