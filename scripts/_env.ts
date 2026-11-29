// Carrega variáveis de um arquivo .env, se existir, SEM sobrescrever as que já vieram do ambiente.
// No Docker as variáveis vêm do contêiner (env_file do compose) e este arquivo normalmente não existe.
// No Windows de desenvolvimento, lê o .env.local como antes.
// Importe ANTES de qualquer outro módulo: import "./_env";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const arquivo = process.env.ENV_FILE || path.resolve(process.cwd(), ".env.local");
if (existsSync(arquivo)) {
  for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(linha);
    if (!m || linha.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
process.env.TZ ||= "America/Sao_Paulo";
