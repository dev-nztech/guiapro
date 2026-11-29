// Cifra simétrica (AES-256-GCM) para segredos guardados no banco: senha SMTP do usuário e segredo do 2FA.
// A chave vem do AUTH_SECRET (ou CHAVE_CIFRA, se definida). Trocar a chave invalida o que foi cifrado.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function chave(): Buffer {
  const base = process.env.CHAVE_CIFRA || process.env.AUTH_SECRET;
  if (!base) throw new Error("Defina AUTH_SECRET (ou CHAVE_CIFRA) no .env.local para guardar segredos.");
  return createHash("sha256").update(base).digest();
}

export function cifrar(texto: string, k: Buffer = chave()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), dados.toString("base64")].join(":");
}

export function decifrar(valor: string, k: Buffer = chave()): string {
  const [v, iv, tag, dados] = valor.split(":");
  if (v !== "v1" || !iv || !tag || !dados) throw new Error("Valor cifrado inválido.");
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(dados, "base64")), d.final()]).toString("utf8");
}
