// Aplica o schema e as migrações pendentes, em ordem, usando o próprio usuário do sistema (DATABASE_*).
// Roda sozinho na subida do contêiner app (docker/app-entrypoint.sh) e também à mão: npm run migrar
//
// - Banco sem a tabela "migracoes": aplica replica/schema.sql (001) e segue.
// - Cada arquivo replica/migrations/NNN_*.sql ainda não registrado em "migracoes" é aplicado e registrado.
// - Trava (GET_LOCK) para dois contêineres nunca migrarem ao mesmo tempo.
// - Só mexe no banco DATABASE_NAME: o usuário do GuiaPro não tem acesso a nenhum outro banco do servidor.
import "./_env";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

const banco = process.env.DATABASE_NAME || "prazos_entregas";
const raiz = path.resolve(process.cwd(), "replica");

/** Os arquivos SQL fixam "USE prazos_entregas"; em outro nome de banco, troca. */
const ajustar = (sqlTexto: string) =>
  banco === "prazos_entregas" ? sqlTexto : sqlTexto.replace(/\bprazos_entregas\b/g, banco);

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST ?? "127.0.0.1",
    port: Number(process.env.DATABASE_PORT ?? 3306),
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD ?? "",
    database: banco,
    multipleStatements: true,
    charset: "utf8mb4",
    timezone: "Z",
  });
  try {
    await conn.query("SET time_zone = '+00:00'");
    const [[trava]] = (await conn.query("SELECT GET_LOCK('guiapro-migracoes', 120) AS ok")) as unknown as [[{ ok: number }]];
    if (trava?.ok !== 1) throw new Error("Outra migração está rodando (trava não obtida em 120 s).");

    const [tabela] = (await conn.query("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'migracoes'", [banco])) as unknown as [{ n: number }[]];
    if (!Number(tabela[0]?.n)) {
      const [qtd] = (await conn.query("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?", [banco])) as unknown as [{ n: number }[]];
      if (Number(qtd[0]?.n) > 0) throw new Error(`O banco ${banco} já tem tabelas, mas não tem a tabela "migracoes". Nada foi alterado: confira o banco.`);
      console.log(">> banco vazio: aplicando replica/schema.sql");
      await conn.query(ajustar(readFileSync(path.join(raiz, "schema.sql"), "utf8")));
    }

    const lerAplicadas = async () => {
      const [linhas] = (await conn.query("SELECT nome FROM migracoes")) as unknown as [{ nome: string }[]];
      return new Set(linhas.map((l) => l.nome));
    };
    let aplicadas = await lerAplicadas().catch(() => new Set<string>());
    const arquivos = readdirSync(path.join(raiz, "migrations")).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    let novas = 0;
    for (const f of arquivos) {
      const nome = f.replace(/\.sql$/, "");
      if (aplicadas.has(nome)) continue;
      console.log(`>> aplicando ${nome}`);
      await conn.query(ajustar(readFileSync(path.join(raiz, "migrations", f), "utf8")));
      // garante o registro mesmo se o arquivo não tiver o INSERT
      await conn.query("INSERT IGNORE INTO migracoes (nome) VALUES (?)", [nome]);
      aplicadas = await lerAplicadas();
      novas++;
    }
    console.log(novas ? `Migrações aplicadas: ${novas}.` : "Banco em dia.");
  } finally {
    await conn.query("SELECT RELEASE_LOCK('guiapro-migracoes')").catch(() => undefined);
    await conn.end();
  }
}

main().catch((e) => {
  console.error("Falha na migração:", (e as Error).message);
  process.exit(1);
});
