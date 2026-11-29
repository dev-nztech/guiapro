// ZIP em fluxo (método "store", sem compressão), sem dependências. Suficiente para backup de PDFs/imagens,
// que já vêm comprimidos. Limite do formato ZIP clássico: 4 GB no total e 65 535 arquivos.
import { createReadStream } from "node:fs";

const TABELA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < buf.length; i++) c = TABELA[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

function dataDos(d: Date) {
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const data = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { hora, data };
}

export interface ItemZip { nome: string; caminho: string; mtime: Date }

const LIMITE = 0xffffffff;

/** Gera o ZIP aos pedaços. Para antes de passar de 4 GB (e avisa num arquivo LEIA-ME.txt dentro do ZIP). */
export async function* gerarZip(itens: ItemZip[]): AsyncGenerator<Uint8Array> {
  const central: Buffer[] = [];
  let offset = 0;
  let n = 0;
  let cortado = 0;
  const entrada = async function* (nome: string, mtime: Date, dados: () => AsyncIterable<Uint8Array>) {
    const nomeB = Buffer.from(nome.replace(/\\/g, "/"), "utf8");
    const { hora, data } = dataDos(mtime);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0808, 6); // bit 3 (tamanhos depois) + bit 11 (UTF-8)
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(hora, 10);
    local.writeUInt16LE(data, 12);
    local.writeUInt16LE(nomeB.length, 26);
    yield local;
    yield nomeB;
    let crc = 0, tam = 0;
    for await (const pedaco of dados()) {
      crc = crc32(pedaco, crc);
      tam += pedaco.length;
      yield pedaco;
    }
    const desc = Buffer.alloc(16);
    desc.writeUInt32LE(0x08074b50, 0);
    desc.writeUInt32LE(crc, 4);
    desc.writeUInt32LE(tam, 8);
    desc.writeUInt32LE(tam, 12);
    yield desc;
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0808, 8);
    c.writeUInt16LE(hora, 12);
    c.writeUInt16LE(data, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(tam, 20);
    c.writeUInt32LE(tam, 24);
    c.writeUInt16LE(nomeB.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nomeB);
    offset += 30 + nomeB.length + tam + 16;
    n++;
  };

  for (const it of itens) {
    if (n >= 65000) { cortado++; continue; }
    let tamanho = 0;
    try { tamanho = (await import("node:fs/promises").then((f) => f.stat(it.caminho))).size; } catch { continue; }
    if (offset + tamanho + 1024 >= LIMITE - 10 * 1024 * 1024) { cortado++; continue; }
    yield* entrada(it.nome, it.mtime, () => createReadStream(it.caminho));
  }
  if (cortado) {
    const txt = Buffer.from(`${cortado} arquivo(s) ficaram de fora: o ZIP chegou perto do limite de 4 GB / 65 mil arquivos. Copie a pasta FILES_DIR diretamente para um backup completo.\r\n`);
    yield* entrada("LEIA-ME.txt", new Date(), async function* () { yield txt; });
  }
  const centralB = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(n, 8);
  fim.writeUInt16LE(n, 10);
  fim.writeUInt32LE(centralB.length, 12);
  fim.writeUInt32LE(offset, 16);
  yield centralB;
  yield fim;
}
