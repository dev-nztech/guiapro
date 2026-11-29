// Leitura de arquivo .pfx / .p12 (PKCS#12) com senha, sem bibliotecas externas.
// Extrai SÓ os certificados públicos (para preencher titular, CNPJ, validade…). A chave privada não é aberta.
// Suporta: MAC SHA-1/SHA-256/384/512 (confere a senha), certificados cifrados com
//   - PBES2 + PBKDF2 (AES-128/192/256-CBC, 3DES)          → .pfx modernos (OpenSSL 3, Windows 10+)
//   - pbeWithSHAAnd3-KeyTripleDES-CBC / 2-Key 3DES        → .pfx de AC e Windows antigos
//   - pbeWithSHAAnd40BitRC2-CBC / 128BitRC2-CBC           → .pfx "legados" (RC2 implementado aqui, RFC 2268)
// e arquivos codificados em BER com comprimento indefinido.
import { createDecipheriv, createHash, createHmac, pbkdf2Sync, timingSafeEqual } from "node:crypto";

// ---------- ASN.1 (DER/BER) ----------
interface No { tag: number; construido: boolean; ini: number; fim: number; ci: number; cf: number; buf: Buffer; filhos: No[] }

function ler(buf: Buffer, pos: number): No {
  if (pos + 2 > buf.length) throw new Error("estrutura truncada");
  const tag = buf[pos];
  const construido = (tag & 0x20) !== 0;
  let p = pos + 1;
  let len = buf[p++];
  const filhos: No[] = [];
  if (len === 0x80) {
    // comprimento indefinido (BER): filhos até 00 00
    if (!construido) throw new Error("BER inválido");
    const ci = p;
    while (!(buf[p] === 0 && buf[p + 1] === 0)) {
      const f = ler(buf, p);
      filhos.push(f);
      p = f.fim;
      if (p >= buf.length) throw new Error("BER sem fim");
    }
    return { tag, construido, ini: pos, fim: p + 2, ci, cf: p, buf, filhos };
  }
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n > 4) throw new Error("comprimento grande demais");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[p++];
  }
  const ci = p;
  const cf = p + len;
  if (cf > buf.length) throw new Error("estrutura truncada");
  if (construido) {
    let q = ci;
    while (q < cf) {
      const f = ler(buf, q);
      filhos.push(f);
      q = f.fim;
    }
  }
  return { tag, construido, ini: pos, fim: cf, ci, cf, buf, filhos };
}

const filho = (n: No, i: number): No => {
  const f = n.filhos[i];
  if (!f) throw new Error("campo ausente");
  return f;
};

/** Bytes de um OCTET STRING (primitivo ou "construído" em BER) ou de um [n] IMPLICIT. */
function octetos(n: No): Buffer {
  if (!n.construido) return n.buf.subarray(n.ci, n.cf);
  return Buffer.concat(n.filhos.map(octetos));
}

function oid(n: No): string {
  const b = n.buf.subarray(n.ci, n.cf);
  const partes: number[] = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) { partes.push(v); v = 0; }
  }
  return partes.join(".");
}

function inteiro(n: No): number {
  let v = 0;
  for (let i = n.ci; i < n.cf; i++) v = v * 256 + n.buf[i];
  return v;
}

// ---------- Derivação de chave PKCS#12 (RFC 7292, apêndice B) ----------
const HASH: Record<string, { nome: string; u: number; v: number }> = {
  "1.3.14.3.2.26": { nome: "sha1", u: 20, v: 64 },
  "2.16.840.1.101.3.4.2.1": { nome: "sha256", u: 32, v: 64 },
  "2.16.840.1.101.3.4.2.2": { nome: "sha384", u: 48, v: 128 },
  "2.16.840.1.101.3.4.2.3": { nome: "sha512", u: 64, v: 128 },
};

function senhaBmp(senha: string, terminador = true): Buffer {
  const b = Buffer.alloc(senha.length * 2 + (terminador ? 2 : 0));
  for (let i = 0; i < senha.length; i++) b.writeUInt16BE(senha.charCodeAt(i), i * 2);
  return b;
}

export function kdfPkcs12(hashNome: string, senha: Buffer, sal: Buffer, id: number, iteracoes: number, n: number): Buffer {
  const h = Object.values(HASH).find((x) => x.nome === hashNome);
  if (!h) throw new Error(`hash não suportado: ${hashNome}`);
  const { u, v } = h;
  const D = Buffer.alloc(v, id);
  const encher = (x: Buffer) => {
    if (!x.length) return Buffer.alloc(0);
    const t = v * Math.ceil(x.length / v);
    const r = Buffer.alloc(t);
    for (let i = 0; i < t; i++) r[i] = x[i % x.length];
    return r;
  };
  const I = Buffer.concat([encher(sal), encher(senha)]);
  const saida: Buffer[] = [];
  for (let c = 0; c < Math.ceil(n / u); c++) {
    let A = createHash(hashNome).update(D).update(I).digest();
    for (let r = 1; r < iteracoes; r++) A = createHash(hashNome).update(A).digest();
    saida.push(A);
    const B = Buffer.alloc(v);
    for (let i = 0; i < v; i++) B[i] = A[i % u];
    for (let j = 0; j < I.length; j += v) {
      let vai = 1;
      for (let k = v - 1; k >= 0; k--) {
        const s = I[j + k] + B[k] + vai;
        I[j + k] = s & 0xff;
        vai = s >> 8;
      }
    }
  }
  return Buffer.concat(saida).subarray(0, n);
}

// ---------- RC2 (RFC 2268), só decifragem CBC ----------
const PITABLE = [0xd9,0x78,0xf9,0xc4,0x19,0xdd,0xb5,0xed,0x28,0xe9,0xfd,0x79,0x4a,0xa0,0xd8,0x9d,0xc6,0x7e,0x37,0x83,0x2b,0x76,0x53,0x8e,0x62,0x4c,0x64,0x88,0x44,0x8b,0xfb,0xa2,0x17,0x9a,0x59,0xf5,0x87,0xb3,0x4f,0x13,0x61,0x45,0x6d,0x8d,0x09,0x81,0x7d,0x32,0xbd,0x8f,0x40,0xeb,0x86,0xb7,0x7b,0x0b,0xf0,0x95,0x21,0x22,0x5c,0x6b,0x4e,0x82,0x54,0xd6,0x65,0x93,0xce,0x60,0xb2,0x1c,0x73,0x56,0xc0,0x14,0xa7,0x8c,0xf1,0xdc,0x12,0x75,0xca,0x1f,0x3b,0xbe,0xe4,0xd1,0x42,0x3d,0xd4,0x30,0xa3,0x3c,0xb6,0x26,0x6f,0xbf,0x0e,0xda,0x46,0x69,0x07,0x57,0x27,0xf2,0x1d,0x9b,0xbc,0x94,0x43,0x03,0xf8,0x11,0xc7,0xf6,0x90,0xef,0x3e,0xe7,0x06,0xc3,0xd5,0x2f,0xc8,0x66,0x1e,0xd7,0x08,0xe8,0xea,0xde,0x80,0x52,0xee,0xf7,0x84,0xaa,0x72,0xac,0x35,0x4d,0x6a,0x2a,0x96,0x1a,0xd2,0x71,0x5a,0x15,0x49,0x74,0x4b,0x9f,0xd0,0x5e,0x04,0x18,0xa4,0xec,0xc2,0xe0,0x41,0x6e,0x0f,0x51,0xcb,0xcc,0x24,0x91,0xaf,0x50,0xa1,0xf4,0x70,0x39,0x99,0x7c,0x3a,0x85,0x23,0xb8,0xb4,0x7a,0xfc,0x02,0x36,0x5b,0x25,0x55,0x97,0x31,0x2d,0x5d,0xfa,0x98,0xe3,0x8a,0x92,0xae,0x05,0xdf,0x29,0x10,0x67,0x6c,0xba,0xc9,0xd3,0x00,0xe6,0xcf,0xe1,0x9e,0xa8,0x2c,0x63,0x16,0x01,0x3f,0x58,0xe2,0x89,0xa9,0x0d,0x38,0x34,0x1b,0xab,0x33,0xff,0xb0,0xbb,0x48,0x0c,0x5f,0xb9,0xb1,0xcd,0x2e,0xc5,0xf3,0xdb,0x47,0xe5,0xa5,0x9c,0x77,0x0a,0xa6,0x20,0x68,0xfe,0x7f,0xc1,0xad];

function chaveRc2(chave: Buffer, bitsEfetivos: number): Uint16Array {
  const L = new Uint8Array(128);
  const T = chave.length;
  L.set(chave);
  for (let i = T; i < 128; i++) L[i] = PITABLE[(L[i - 1] + L[i - T]) & 255];
  const T8 = Math.ceil(bitsEfetivos / 8);
  const TM = 255 % 2 ** (8 + bitsEfetivos - 8 * T8);
  L[128 - T8] = PITABLE[L[128 - T8] & TM];
  for (let i = 127 - T8; i >= 0; i--) L[i] = PITABLE[L[i + 1] ^ L[i + T8]];
  const K = new Uint16Array(64);
  for (let i = 0; i < 64; i++) K[i] = L[2 * i] + 256 * L[2 * i + 1];
  return K;
}

function decifrarBlocoRc2(K: Uint16Array, bloco: Buffer): Buffer {
  const R = [bloco.readUInt16LE(0), bloco.readUInt16LE(2), bloco.readUInt16LE(4), bloco.readUInt16LE(6)];
  const S = [1, 2, 3, 5];
  let j = 63;
  const mix = () => {
    for (let i = 3; i >= 0; i--) {
      R[i] = ((R[i] >>> S[i]) | (R[i] << (16 - S[i]))) & 0xffff;
      R[i] = (R[i] - K[j] - (R[(i + 3) % 4] & R[(i + 2) % 4]) - (~R[(i + 3) % 4] & 0xffff & R[(i + 1) % 4])) & 0xffff;
      j--;
    }
  };
  const mash = () => {
    for (let i = 3; i >= 0; i--) R[i] = (R[i] - K[R[(i + 3) % 4] & 63]) & 0xffff;
  };
  for (let r = 0; r < 5; r++) mix();
  mash();
  for (let r = 0; r < 6; r++) mix();
  mash();
  for (let r = 0; r < 5; r++) mix();
  const out = Buffer.alloc(8);
  R.forEach((w, i) => out.writeUInt16LE(w, i * 2));
  return out;
}

function decifrarRc2Cbc(dados: Buffer, chave: Buffer, iv: Buffer, bits: number): Buffer {
  if (dados.length % 8) throw new Error("tamanho inválido");
  const K = chaveRc2(chave, bits);
  const out = Buffer.alloc(dados.length);
  let anterior = iv;
  for (let p = 0; p < dados.length; p += 8) {
    const c = dados.subarray(p, p + 8);
    const d = decifrarBlocoRc2(K, c);
    for (let i = 0; i < 8; i++) out[p + i] = d[i] ^ anterior[i];
    anterior = c;
  }
  return tirarPreenchimento(out, 8);
}

function tirarPreenchimento(b: Buffer, bloco: number): Buffer {
  const n = b[b.length - 1];
  if (!n || n > bloco || n > b.length) throw new Error("preenchimento inválido");
  for (let i = b.length - n; i < b.length; i++) if (b[i] !== n) throw new Error("preenchimento inválido");
  return b.subarray(0, b.length - n);
}

// ---------- Decifragem dos certificados ----------
const PBE_PKCS12: Record<string, { cifra: "3des" | "2des" | "rc2"; chave: number; bits?: number }> = {
  "1.2.840.113549.1.12.1.3": { cifra: "3des", chave: 24 },
  "1.2.840.113549.1.12.1.4": { cifra: "2des", chave: 16 },
  "1.2.840.113549.1.12.1.5": { cifra: "rc2", chave: 16, bits: 128 },
  "1.2.840.113549.1.12.1.6": { cifra: "rc2", chave: 5, bits: 40 },
};
const CIFRA_PBES2: Record<string, { nome: string; chave: number }> = {
  "2.16.840.1.101.3.4.1.2": { nome: "aes-128-cbc", chave: 16 },
  "2.16.840.1.101.3.4.1.22": { nome: "aes-192-cbc", chave: 24 },
  "2.16.840.1.101.3.4.1.42": { nome: "aes-256-cbc", chave: 32 },
  "1.2.840.113549.3.7": { nome: "des-ede3-cbc", chave: 24 },
};
const PRF: Record<string, string> = { "1.2.840.113549.2.7": "sha1", "1.2.840.113549.2.8": "sha224", "1.2.840.113549.2.9": "sha256", "1.2.840.113549.2.10": "sha384", "1.2.840.113549.2.11": "sha512" };

function decifrar(alg: No, dados: Buffer, senha: string, bmp: Buffer): Buffer {
  const id = oid(filho(alg, 0));
  const pbe = PBE_PKCS12[id];
  if (pbe) {
    const params = filho(alg, 1);
    const sal = octetos(filho(params, 0));
    const it = inteiro(filho(params, 1));
    const chave = kdfPkcs12("sha1", bmp, sal, 1, it, pbe.chave);
    const iv = kdfPkcs12("sha1", bmp, sal, 2, it, 8);
    if (pbe.cifra === "rc2") return decifrarRc2Cbc(dados, chave, iv, pbe.bits!);
    const k3 = pbe.cifra === "2des" ? Buffer.concat([chave, chave.subarray(0, 8)]) : chave;
    const d = createDecipheriv("des-ede3-cbc", k3, iv);
    return Buffer.concat([d.update(dados), d.final()]);
  }
  if (id === "1.2.840.113549.1.5.13") {
    const params = filho(alg, 1);
    const kdf = filho(params, 0);
    if (oid(filho(kdf, 0)) !== "1.2.840.113549.1.5.12") throw new Error("derivação de chave não suportada");
    const kp = filho(kdf, 1);
    const sal = octetos(filho(kp, 0));
    const it = inteiro(filho(kp, 1));
    let prf = "sha1";
    for (const extra of kp.filhos.slice(2)) if (extra.tag === 0x30) prf = PRF[oid(filho(extra, 0))] ?? prf;
    const enc = filho(params, 1);
    const cifra = CIFRA_PBES2[oid(filho(enc, 0))];
    if (!cifra) throw new Error(`cifra não suportada (${oid(filho(enc, 0))})`);
    const iv = octetos(filho(enc, 1));
    const chave = pbkdf2Sync(Buffer.from(senha, "utf8"), sal, it, cifra.chave, prf);
    const d = createDecipheriv(cifra.nome, chave, iv);
    return Buffer.concat([d.update(dados), d.final()]);
  }
  throw new Error(`cifra não suportada (${id})`);
}

const OID_DATA = "1.2.840.113549.1.7.1";
const OID_ENCRYPTED = "1.2.840.113549.1.7.6";
const OID_CERT_BAG = "1.2.840.113549.1.12.10.1.3";
const OID_KEY_BAG = "1.2.840.113549.1.12.10.1.2";
const OID_X509 = "1.2.840.113549.1.9.22.1";

export class ErroPfx extends Error {
  codigo: "senha" | "formato" | "suporte";
  constructor(codigo: "senha" | "formato" | "suporte", msg: string) {
    super(msg);
    this.codigo = codigo;
  }
}

/** Certificados (DER) contidos no .pfx. Erro "senha" quando a senha não confere. */
export function certificadosDoPfx(arquivo: Buffer, senha: string): Buffer[] {
  let raiz: No;
  let authData: Buffer;
  try {
    raiz = ler(arquivo, 0);
    const ci = filho(raiz, 1);
    if (oid(filho(ci, 0)) !== OID_DATA) throw new Error("conteúdo não é PKCS#7 data");
    authData = octetos(filho(filho(ci, 1), 0));
  } catch {
    throw new ErroPfx("formato", "O arquivo não é um certificado .pfx/.p12 válido.");
  }

  // senha: confere pelo MAC; testa com e sem o terminador (senha vazia varia entre programas)
  let bmp = senhaBmp(senha);
  const mac = raiz.filhos[2];
  if (mac) {
    const di = filho(mac, 0);
    const h = HASH[oid(filho(filho(di, 0), 0))];
    if (!h) throw new ErroPfx("suporte", "Tipo de verificação de senha (MAC) não suportado neste .pfx.");
    const esperado = octetos(filho(di, 1));
    const sal = octetos(filho(mac, 1));
    const it = mac.filhos[2] ? inteiro(mac.filhos[2]) : 1;
    const confere = (b: Buffer) => {
      const k = kdfPkcs12(h.nome, b, sal, 3, it, h.u);
      const calc = createHmac(h.nome, k).update(authData).digest();
      return calc.length === esperado.length && timingSafeEqual(calc, esperado);
    };
    const opcoes = senha === "" ? [senhaBmp(""), Buffer.alloc(0)] : [bmp];
    const ok = opcoes.find(confere);
    if (!ok) throw new ErroPfx("senha", "Senha do certificado incorreta.");
    bmp = ok;
  }

  const certs: Buffer[] = [];
  const chavesCifradas: No[] = [];
  let senhaConferida = Boolean(mac);
  const lerBolsas = (sc: Buffer) => {
    for (const bolsa of ler(sc, 0).filhos) {
      if (oid(filho(bolsa, 0)) === OID_KEY_BAG) chavesCifradas.push(filho(filho(bolsa, 1), 0));
      if (oid(filho(bolsa, 0)) !== OID_CERT_BAG) continue;
      const cb = filho(filho(bolsa, 1), 0);
      if (oid(filho(cb, 0)) !== OID_X509) continue;
      certs.push(Buffer.from(octetos(filho(filho(cb, 1), 0))));
    }
  };
  try {
    for (const ci of ler(authData, 0).filhos) {
      const tipo = oid(filho(ci, 0));
      if (tipo === OID_DATA) lerBolsas(octetos(filho(filho(ci, 1), 0)));
      else if (tipo === OID_ENCRYPTED) {
        const eci = filho(filho(filho(ci, 1), 0), 1);
        const conteudo = eci.filhos[2];
        if (!conteudo) continue;
        let claro: Buffer;
        try {
          claro = decifrar(filho(eci, 1), octetos(conteudo), senha, bmp);
        } catch (e) {
          const m = (e as Error).message;
          if (m.startsWith("cifra não suportada") || m.startsWith("derivação")) throw new ErroPfx("suporte", `Este .pfx usa uma ${m}.`);
          throw new ErroPfx("senha", "Senha do certificado incorreta.");
        }
        senhaConferida = true;
        lerBolsas(claro);
      }
    }
  } catch (e) {
    if (e instanceof ErroPfx) throw e;
    throw new ErroPfx("formato", "Não consegui ler o conteúdo do .pfx.");
  }
  // sem MAC e com certificados em claro (raro): a senha só protege a chave privada. Confere a senha
  // decifrando-a e descartando o resultado na hora (não é guardada nem usada).
  if (!senhaConferida && chavesCifradas.length) {
    let chave: Buffer | null = null;
    try {
      const epki = chavesCifradas[0];
      chave = decifrar(filho(epki, 0), octetos(filho(epki, 1)), senha, bmp);
      if (chave[0] !== 0x30) throw new Error("estrutura");
    } catch {
      throw new ErroPfx("senha", "Senha do certificado incorreta.");
    } finally {
      chave?.fill(0);
    }
  }
  if (!certs.length) throw new ErroPfx("formato", "O .pfx não contém certificado.");
  return certs;
}
