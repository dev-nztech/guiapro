// Gera um AUTH_SECRET aleatório para colar no .env.local
import { randomBytes } from "node:crypto";
console.log(`AUTH_SECRET=${randomBytes(32).toString("base64")}`);
