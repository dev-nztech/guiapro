// Extrator de texto de PDF sem dependências externas (só node:zlib).
// Cobre o que os emissores de guias (Receita, Simples, eSocial, prefeituras, bancos) geram:
// streams FlateDecode, object streams (PDF 1.5+), fontes simples e CID (Identity-H) com ToUnicode,
// Form XObjects. Não faz OCR: PDF escaneado (só imagem) devolve texto vazio.
import { inflateSync, constants } from "node:zlib";

type Nome = { n: string };
type Ref = { r: number };
type Valor = number | boolean | null | string | Buffer | Nome | Ref | Valor[] | Dic;
type Dic = { d: Record<string, Valor> };
interface Objeto { valor: Valor; stream?: Buffer }

const ehNome = (v: Valor): v is Nome => typeof v === "object" && v !== null && "n" in v;
const ehRef = (v: Valor): v is Ref => typeof v === "object" && v !== null && "r" in v;
const ehDic = (v: Valor): v is Dic => typeof v === "object" && v !== null && "d" in v;
const BRANCO = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIM = new Set("()<>[]{}/%".split("").map((c) => c.charCodeAt(0)));

// ---------------- tokenizador de objetos ----------------

class Leitor {
  pos: number;
  readonly b: Buffer;
  constructor(b: Buffer, inicio = 0) { this.b = b; this.pos = inicio; }

  pular() {
    const b = this.b;
    while (this.pos < b.length) {
      const c = b[this.pos];
      if (BRANCO.has(c)) this.pos++;
      else if (c === 0x25 /* % */) { while (this.pos < b.length && b[this.pos] !== 0x0a && b[this.pos] !== 0x0d) this.pos++; }
      else break;
    }
  }

  palavra(): string {
    const ini = this.pos;
    while (this.pos < this.b.length && !BRANCO.has(this.b[this.pos]) && !DELIM.has(this.b[this.pos])) this.pos++;
    return this.b.toString("latin1", ini, this.pos);
  }

  stringLiteral(): Buffer {
    const b = this.b;
    const out: number[] = [];
    let nivel = 1;
    this.pos++; // (
    while (this.pos < b.length) {
      let c = b[this.pos++];
      if (c === 0x5c /* \ */) {
        c = b[this.pos++];
        const mapa: Record<number, number> = { 0x6e: 10, 0x72: 13, 0x74: 9, 0x62: 8, 0x66: 12, 0x28: 0x28, 0x29: 0x29, 0x5c: 0x5c };
        if (c in mapa) out.push(mapa[c]);
        else if (c >= 0x30 && c <= 0x37) {
          let oct = c - 0x30;
          for (let k = 0; k < 2 && b[this.pos] >= 0x30 && b[this.pos] <= 0x37; k++) oct = oct * 8 + (b[this.pos++] - 0x30);
          out.push(oct & 0xff);
        } else if (c === 0x0d) { if (b[this.pos] === 0x0a) this.pos++; }
        else if (c !== 0x0a) out.push(c);
      } else if (c === 0x28) { nivel++; out.push(c); }
      else if (c === 0x29) { if (--nivel === 0) break; out.push(c); }
      else out.push(c);
    }
    return Buffer.from(out);
  }

  stringHex(): Buffer {
    const fim = this.b.indexOf(0x3e, this.pos);
    const hex = this.b.toString("latin1", this.pos + 1, fim < 0 ? this.b.length : fim).replace(/[^0-9a-fA-F]/g, "");
    this.pos = fim < 0 ? this.b.length : fim + 1;
    return Buffer.from(hex.length % 2 ? hex + "0" : hex, "hex");
  }

  /** Lê um valor; devolve undefined se o próximo token é um operador (conteúdo de página) ou fim. */
  valor(): Valor | undefined {
    this.pular();
    const b = this.b;
    if (this.pos >= b.length) return undefined;
    const c = b[this.pos];
    if (c === 0x2f /* / */) {
      this.pos++;
      return { n: this.palavra().replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) };
    }
    if (c === 0x28) return this.stringLiteral();
    if (c === 0x3c /* < */) {
      if (b[this.pos + 1] === 0x3c) {
        this.pos += 2;
        const d: Record<string, Valor> = {};
        for (;;) {
          this.pular();
          if (this.pos >= b.length) break;
          if (b[this.pos] === 0x3e && b[this.pos + 1] === 0x3e) { this.pos += 2; break; }
          const k = this.valor();
          if (k === undefined) { this.pos++; continue; }
          if (!ehNome(k)) continue;
          const v = this.valor();
          if (v !== undefined) d[k.n] = v;
        }
        return { d };
      }
      return this.stringHex();
    }
    if (c === 0x5b /* [ */) {
      this.pos++;
      const arr: Valor[] = [];
      for (;;) {
        this.pular();
        if (this.pos >= b.length) break;
        if (b[this.pos] === 0x5d) { this.pos++; break; }
        const v = this.valor();
        if (v === undefined) { this.palavra() || this.pos++; continue; }
        arr.push(v);
      }
      return arr;
    }
    if ((c >= 0x30 && c <= 0x39) || c === 0x2d || c === 0x2b || c === 0x2e) {
      const ini = this.pos;
      const n = Number(this.palavra());
      if (Number.isNaN(n)) { this.pos = ini; return undefined; }
      // "12 0 R" = referência
      const volta = this.pos;
      this.pular();
      const ini2 = this.pos;
      const g = this.palavra();
      if (/^\d+$/.test(g)) {
        this.pular();
        if (this.b[this.pos] === 0x52 /* R */ && (this.pos + 1 >= b.length || BRANCO.has(b[this.pos + 1]) || DELIM.has(b[this.pos + 1]))) {
          this.pos++;
          return { r: n };
        }
      }
      void ini2;
      this.pos = volta;
      return n;
    }
    const ini = this.pos;
    const w = this.palavra();
    if (w === "true") return true;
    if (w === "false") return false;
    if (w === "null") return null;
    this.pos = ini;
    return undefined;
  }
}

// ---------------- estrutura do arquivo ----------------

function decodificar(dic: Dic, dados: Buffer): Buffer | null {
  let filtros = dic.d.Filter;
  if (filtros === undefined) return dados;
  if (!Array.isArray(filtros)) filtros = [filtros];
  let out = dados;
  for (const f of filtros) {
    if (!ehNome(f)) return null;
    if (f.n === "FlateDecode" || f.n === "Fl") {
      try {
        out = inflateSync(out, { finishFlush: constants.Z_SYNC_FLUSH });
      } catch {
        return null;
      }
      const parms = dic.d.DecodeParms;
      const pred = ehDic(parms as Valor) ? (parms as Dic).d.Predictor : undefined;
      if (typeof pred === "number" && pred >= 10) out = despredizer(out, Number((parms as Dic).d.Columns ?? 1));
    } else if (f.n === "ASCII85Decode" || f.n === "A85") out = ascii85(out);
    else if (f.n === "ASCIIHexDecode" || f.n === "AHx") out = Buffer.from(out.toString("latin1").replace(/>.*$/s, "").replace(/[^0-9a-fA-F]/g, ""), "hex");
    else return null; // imagens (DCT, CCITT...) e filtros raros: ignorados
  }
  return out;
}

function ascii85(b: Buffer): Buffer {
  let txt = b.toString("latin1").replace(/\s/g, "");
  if (txt.startsWith("<~")) txt = txt.slice(2);
  const fim = txt.indexOf("~>");
  if (fim >= 0) txt = txt.slice(0, fim);
  const out: number[] = [];
  let grupo: number[] = [];
  for (const ch of txt) {
    if (ch === "z" && grupo.length === 0) { out.push(0, 0, 0, 0); continue; }
    const c = ch.charCodeAt(0) - 33;
    if (c < 0 || c > 84) continue;
    grupo.push(c);
    if (grupo.length === 5) {
      let v = 0;
      for (const g of grupo) v = v * 85 + g;
      out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
      grupo = [];
    }
  }
  if (grupo.length) {
    const n = grupo.length;
    while (grupo.length < 5) grupo.push(84);
    let v = 0;
    for (const g of grupo) v = v * 85 + g;
    const bytes = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    out.push(...bytes.slice(0, n - 1));
  }
  return Buffer.from(out);
}

/** PNG predictors (usados em xref streams; raros em conteúdo). */
function despredizer(b: Buffer, col: number): Buffer {
  const linha = col + 1;
  const out = Buffer.alloc(Math.floor(b.length / linha) * col);
  const ant = Buffer.alloc(col);
  for (let i = 0, o = 0; i + linha <= b.length; i += linha, o += col) {
    const tipo = b[i];
    for (let j = 0; j < col; j++) {
      const x = b[i + 1 + j];
      const a = j ? out[o + j - 1] : 0;
      const c = j ? ant[j - 1] : 0;
      const up = ant[j];
      let v = x;
      if (tipo === 1) v = x + a;
      else if (tipo === 2) v = x + up;
      else if (tipo === 3) v = x + ((a + up) >> 1);
      else if (tipo === 4) { const p = a + up - c; const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); }
      out[o + j] = v & 0xff;
    }
    out.copy(ant, 0, o, o + col);
  }
  return out;
}

class Documento {
  objs = new Map<number, Objeto>();
  criptografado = false;
  readonly b: Buffer;

  constructor(b: Buffer) {
    this.b = b;
    const txt = b.toString("latin1");
    if (/\/Encrypt\s/.test(txt)) this.criptografado = true;
    const re = /(\d+)\s+(\d+)\s+obj\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(txt))) {
      const num = Number(m[1]);
      const l = new Leitor(b, m.index + m[0].length);
      const valor = l.valor();
      if (valor === undefined) continue;
      const obj: Objeto = { valor };
      l.pular();
      if (txt.startsWith("stream", l.pos) && ehDic(valor)) {
        let ini = l.pos + 6;
        if (b[ini] === 0x0d) ini++;
        if (b[ini] === 0x0a) ini++;
        const len = valor.d.Length;
        let fim = typeof len === "number" && ini + len <= b.length && txt.startsWith("endstream", this.depoisBranco(txt, ini + len)) ? ini + len : -1;
        if (fim < 0) {
          fim = txt.indexOf("endstream", ini);
          if (fim < 0) fim = b.length;
          while (fim > ini && (b[fim - 1] === 0x0a || b[fim - 1] === 0x0d)) fim--;
        }
        obj.stream = b.subarray(ini, fim);
        re.lastIndex = fim;
      }
      this.objs.set(num, obj); // revisões posteriores (atualização incremental) sobrescrevem
    }
    // object streams
    for (const o of [...this.objs.values()]) {
      if (!o.stream || !ehDic(o.valor) || !ehNome(o.valor.d.Type as Valor) || (o.valor.d.Type as Nome).n !== "ObjStm") continue;
      const dados = this.dadosDe(o);
      if (!dados) continue;
      const n = Number(o.valor.d.N), first = Number(o.valor.d.First);
      const cab = new Leitor(dados);
      const pares: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const num = cab.valor(), off = cab.valor();
        if (typeof num !== "number" || typeof off !== "number") break;
        pares.push([num, off]);
      }
      for (const [num, off] of pares) {
        if (this.objs.has(num)) continue;
        const v = new Leitor(dados, first + off).valor();
        if (v !== undefined) this.objs.set(num, { valor: v });
      }
    }
  }

  private depoisBranco(txt: string, i: number) {
    while (i < txt.length && /\s/.test(txt[i])) i++;
    return i;
  }

  dadosDe(o: Objeto | undefined): Buffer | null {
    if (!o?.stream || !ehDic(o.valor)) return null;
    const len = o.valor.d.Length;
    if (ehRef(len as Valor)) {
      const real = this.resolver(len as Valor);
      if (typeof real === "number" && real <= o.stream.length) o.stream = o.stream.subarray(0, real);
    }
    return decodificar(o.valor, o.stream);
  }

  resolver(v: Valor | undefined, prof = 0): Valor | undefined {
    if (v !== undefined && ehRef(v) && prof < 20) return this.resolver(this.objs.get(v.r)?.valor, prof + 1);
    return v;
  }

  dic(v: Valor | undefined): Dic | undefined {
    const r = this.resolver(v);
    return r !== undefined && ehDic(r) ? r : undefined;
  }

  /** Páginas na ordem, com Resources herdados. */
  paginas(): { pagina: Dic; recursos?: Dic }[] {
    const raiz = [...this.objs.values()].map((o) => o.valor).find((v) => ehDic(v) && ehNome(v.d.Type as Valor) && (v.d.Type as Nome).n === "Catalog") as Dic | undefined;
    const out: { pagina: Dic; recursos?: Dic }[] = [];
    const vistos = new Set<Dic>();
    const andar = (no: Dic | undefined, recursos: Dic | undefined, prof: number) => {
      if (!no || vistos.has(no) || prof > 50) return;
      vistos.add(no);
      const rec = this.dic(no.d.Resources) ?? recursos;
      const tipo = no.d.Type as Valor;
      if (ehNome(tipo) && tipo.n === "Page") { out.push({ pagina: no, recursos: rec }); return; }
      const kids = this.resolver(no.d.Kids);
      if (Array.isArray(kids)) for (const k of kids) andar(this.dic(k), rec, prof + 1);
    };
    if (raiz) andar(this.dic(raiz.d.Pages), undefined, 0);
    if (!out.length) {
      for (const o of this.objs.values()) {
        const v = o.valor;
        if (ehDic(v) && ehNome(v.d.Type as Valor) && (v.d.Type as Nome).n === "Page") out.push({ pagina: v, recursos: this.dic(v.d.Resources) });
      }
    }
    return out;
  }

  conteudo(pagina: Dic): Buffer {
    const c = this.resolver(pagina.d.Contents);
    const refs = Array.isArray(c) ? c : [pagina.d.Contents];
    const partes: Buffer[] = [];
    for (const r of refs) {
      const o = r !== undefined && ehRef(r) ? this.objs.get(r.r) : undefined;
      const d = this.dadosDe(o);
      if (d) partes.push(d, Buffer.from("\n"));
    }
    return Buffer.concat(partes);
  }
}

// ---------------- fontes ----------------

interface Fonte { bytes: 1 | 2; mapa: Map<number, string> }

function lerCMap(dados: Buffer): Fonte {
  const txt = dados.toString("latin1");
  const mapa = new Map<number, string>();
  let bytes: 1 | 2 = 1;
  const cs = /begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(txt);
  if (cs && cs[1].length >= 4) bytes = 2;
  const utf16 = (hex: string) => {
    const b = Buffer.from(hex.length % 2 ? hex + "0" : hex, "hex");
    let s = "";
    for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]);
    return s;
  };
  for (const bloco of txt.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of bloco[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) {
      mapa.set(parseInt(m[1], 16), utf16(m[2]));
      if (m[1].length >= 4) bytes = 2;
    }
  }
  for (const bloco of txt.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of bloco[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
      const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16);
      if (m[1].length >= 4) bytes = 2;
      if (hi - lo > 65535) continue;
      if (m[3].startsWith("[")) {
        const itens = [...m[3].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => x[1]);
        itens.forEach((h, i) => mapa.set(lo + i, utf16(h)));
      } else {
        const base = m[3].slice(1, -1);
        const b = Buffer.from(base.length % 2 ? base + "0" : base, "hex");
        for (let c = lo; c <= hi; c++) {
          const x = Buffer.from(b);
          let add = c - lo;
          for (let i = x.length - 1; i >= 0 && add; i--) { const s = x[i] + add; x[i] = s & 0xff; add = s >> 8; }
          mapa.set(c, utf16(x.toString("hex")));
        }
      }
    }
  }
  return { bytes, mapa };
}

// WinAnsi: a faixa 0x80–0x9F difere do Latin-1
const WINANSI: Record<number, string> = { 0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡", 0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ" };

function decodificarTexto(s: Buffer, f: Fonte | undefined): string {
  if (f?.bytes === 2) {
    let out = "";
    for (let i = 0; i + 1 < s.length; i += 2) {
      const c = (s[i] << 8) | s[i + 1];
      out += f.mapa.get(c) ?? "";
    }
    return out;
  }
  let out = "";
  for (const c of s) out += f?.mapa.get(c) ?? WINANSI[c] ?? String.fromCharCode(c);
  return out;
}

// ---------------- interpretação do conteúdo ----------------

function textoDoConteudo(doc: Documento, dados: Buffer, recursos: Dic | undefined, cacheFontes: Map<Dic, Fonte | undefined>, prof = 0): string {
  const fontesDic = doc.dic(recursos?.d.Font);
  const xobjs = doc.dic(recursos?.d.XObject);
  const fonteDe = (nome: string): Fonte | undefined => {
    const fd = doc.dic(fontesDic?.d[nome]);
    if (!fd) return undefined;
    if (cacheFontes.has(fd)) return cacheFontes.get(fd);
    let f: Fonte | undefined;
    const tu = fd.d.ToUnicode;
    if (tu && ehRef(tu)) {
      const d = doc.dadosDe(doc.objs.get(tu.r));
      if (d) f = lerCMap(d);
    }
    const sub = fd.d.Subtype as Valor;
    if (!f && ehNome(sub) && sub.n === "Type0") f = { bytes: 2, mapa: new Map() }; // CID sem ToUnicode: não dá para ler
    cacheFontes.set(fd, f);
    return f;
  };

  const l = new Leitor(dados);
  const pilha: Valor[] = [];
  let fonte: Fonte | undefined;
  let out = "";
  let ultimoY: number | null = null;
  const quebra = () => { if (out && !out.endsWith("\n")) out += "\n"; };
  const espaco = () => { if (out && !/[\s]$/.test(out)) out += " "; };

  while (l.pos < dados.length) {
    const v = l.valor();
    if (v !== undefined) { pilha.push(v); if (pilha.length > 500) pilha.splice(0, 250); continue; }
    l.pular();
    if (l.pos >= dados.length) break;
    let op = l.palavra();
    if (!op) {
      const c = dados[l.pos];
      if (c === 0x27 || c === 0x22) { op = String.fromCharCode(c); l.pos++; }
      else { l.pos++; pilha.length = 0; continue; }
    }
    switch (op) {
      case "BI": { // imagem embutida: pula até EI
        const fim = dados.indexOf(Buffer.from("EI"), dados.indexOf(Buffer.from("ID"), l.pos) + 2);
        l.pos = fim < 0 ? dados.length : fim + 2;
        break;
      }
      case "Tf": {
        const nome = pilha[pilha.length - 2];
        if (nome && ehNome(nome)) fonte = fonteDe(nome.n);
        break;
      }
      case "Tj":
      case "'":
      case '"': {
        if (op !== "Tj") quebra();
        const s = pilha[pilha.length - 1];
        if (Buffer.isBuffer(s)) out += decodificarTexto(s, fonte);
        break;
      }
      case "TJ": {
        const arr = pilha[pilha.length - 1];
        if (Array.isArray(arr)) for (const x of arr) {
          if (Buffer.isBuffer(x)) out += decodificarTexto(x, fonte);
          else if (typeof x === "number" && x < -180) espaco();
        }
        break;
      }
      case "Td":
      case "TD": {
        const ty = pilha[pilha.length - 1], tx = pilha[pilha.length - 2];
        if (typeof ty === "number" && Math.abs(ty) > 0.5) quebra();
        else if (typeof tx === "number" && tx > 0.5) espaco();
        break;
      }
      case "Tm": {
        const y = pilha[pilha.length - 1], x = pilha[pilha.length - 2];
        if (typeof y === "number") {
          if (ultimoY !== null && Math.abs(y - ultimoY) > 1) quebra();
          else if (typeof x === "number") espaco();
          ultimoY = y;
        }
        break;
      }
      case "T*": quebra(); break;
      case "ET": espaco(); break;
      case "Do": {
        const nome = pilha[pilha.length - 1];
        if (prof < 5 && nome && ehNome(nome)) {
          const ref = xobjs?.d[nome.n];
          const o = ref && ehRef(ref) ? doc.objs.get(ref.r) : undefined;
          const st = o && ehDic(o.valor) ? (o.valor.d.Subtype as Valor) : undefined;
          if (o && st && ehNome(st) && st.n === "Form") {
            const d = doc.dadosDe(o);
            if (d) { quebra(); out += textoDoConteudo(doc, d, doc.dic((o.valor as Dic).d.Resources) ?? recursos, cacheFontes, prof + 1); quebra(); }
          }
        }
        break;
      }
    }
    pilha.length = 0;
  }
  return out;
}

export class PdfProtegido extends Error {}

/** Texto do PDF, uma linha por linha visual (aproximada), páginas separadas por linha em branco. */
export function extrairTextoPdf(arquivo: Buffer, maxPaginas = 20): string {
  if (arquivo.toString("latin1", 0, 1024).indexOf("%PDF") < 0) throw new Error("O arquivo não é um PDF.");
  const doc = new Documento(arquivo);
  if (doc.criptografado) throw new PdfProtegido("PDF protegido por senha/criptografia: não é possível ler.");
  const cache = new Map<Dic, Fonte | undefined>();
  const partes: string[] = [];
  for (const { pagina, recursos } of doc.paginas().slice(0, maxPaginas)) {
    partes.push(textoDoConteudo(doc, doc.conteudo(pagina), recursos, cache));
  }
  return partes
    .join("\n\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}
