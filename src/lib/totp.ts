// Códigos de verificação de 6 dígitos (TOTP, RFC 6238), compatíveis com Google Authenticator,
// Microsoft Authenticator, Authy etc. Sem dependências.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(buf: Buffer): string {
  let bits = 0, valor = 0, out = "";
  for (const b of buf) {
    valor = (valor << 8) | b;
    bits += 8;
    while (bits >= 5) { out += ALFABETO[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALFABETO[(valor << (5 - bits)) & 31];
  return out;
}

export function deBase32(txt: string): Buffer {
  const limpo = txt.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, valor = 0;
  const out: number[] = [];
  for (const ch of limpo) {
    const i = ALFABETO.indexOf(ch);
    if (i < 0) throw new Error("Chave inválida.");
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function novoSegredo(): string {
  return base32(randomBytes(20));
}

/** Código para um instante (segundos Unix), passo de 30 s. */
export function codigoTotp(segredo: Buffer | string, segundos = Math.floor(Date.now() / 1000), digitos = 6): string {
  const k = typeof segredo === "string" ? deBase32(segredo) : segredo;
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(segundos / 30)));
  const h = createHmac("sha1", k).update(contador).digest();
  const off = h[h.length - 1] & 15;
  const n = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(n % 10 ** digitos).padStart(digitos, "0");
}

/** Aceita o código do período atual e de um período antes/depois (relógio do celular adiantado/atrasado). */
export function verificarTotp(segredo: string, codigo: string, segundos = Math.floor(Date.now() / 1000)): boolean {
  const c = codigo.replace(/\D/g, "");
  if (c.length !== 6) return false;
  for (const d of [-1, 0, 1]) {
    const esperado = codigoTotp(segredo, segundos + d * 30);
    if (timingSafeEqual(Buffer.from(esperado), Buffer.from(c))) return true;
  }
  return false;
}

export function uriTotp(segredo: string, conta: string, emissor = "GuiaPro"): string {
  return `otpauth://totp/${encodeURIComponent(`${emissor}:${conta}`)}?secret=${segredo}&issuer=${encodeURIComponent(emissor)}&digits=6&period=30`;
}
