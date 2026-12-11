/**
 * Leitura de planilhas do Excel sem dependências: .xlsx (zip + XML) e .xls (BIFF8 dentro de um arquivo OLE/CFB).
 * Devolve a primeira aba como linhas de texto (mesmo formato de lerCsv). Datas e números vêm como o valor bruto
 * (número), sem a formatação da célula.
 */
import { inflateRawSync } from "node:zlib";

export class ErroPlanilha extends Error {}

const LIMITE_DESCOMPACTADO = 80 * 1024 * 1024;

export function tipoPlanilha(b: Uint8Array): "xlsx" | "xls" | null {
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return "xlsx";
  const cfb = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (b.length >= 512 && cfb.every((x, i) => b[i] === x)) return "xls";
  return null;
}

/** Primeira aba da planilha (.xlsx ou .xls) como matriz de textos; linhas vazias no fim são removidas. */
export function lerPlanilha(bytes: Uint8Array): string[][] {
  const tipo = tipoPlanilha(bytes);
  if (tipo === "xlsx") return aparar(lerXlsx(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
  if (tipo === "xls") return aparar(lerXls(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
  throw new ErroPlanilha("O arquivo não é uma planilha do Excel (.xlsx ou .xls).");
}

function aparar(linhas: string[][]): string[][] {
  const r = linhas.map((l) => Array.from(l, (x) => x ?? ""));
  while (r.length && r[r.length - 1].every((x) => !x.trim())) r.pop();
  return r;
}

function numeroTexto(n: number): string {
  if (!Number.isFinite(n)) return "";
  return Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(15)));
}

function colunaDeRef(ref: string): number {
  let c = 0;
  for (const ch of ref.toUpperCase()) {
    const k = ch.charCodeAt(0);
    if (k < 65 || k > 90) break;
    c = c * 26 + (k - 64);
  }
  return c - 1;
}

// ---------------------------------------------------------------- XLSX

function arquivosZip(buf: Buffer): Map<string, () => Buffer> {
  // fim do diretório central: assinatura 0x06054b50 nos últimos 64 KB
  let fim = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--)
    if (buf.readUInt32LE(i) === 0x06054b50) {
      fim = i;
      break;
    }
  if (fim < 0) throw new ErroPlanilha("Planilha .xlsx corrompida.");
  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const mapa = new Map<string, () => Buffer>();
  let somado = 0;
  for (let k = 0; k < total; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new ErroPlanilha("Planilha .xlsx corrompida.");
    const metodo = buf.readUInt16LE(p + 10);
    const tamComp = buf.readUInt32LE(p + 20);
    const tam = buf.readUInt32LE(p + 24);
    const nNome = buf.readUInt16LE(p + 28);
    const nExtra = buf.readUInt16LE(p + 30);
    const nComent = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.toString("utf8", p + 46, p + 46 + nNome);
    p += 46 + nNome + nExtra + nComent;
    somado += tam;
    if (somado > LIMITE_DESCOMPACTADO) throw new ErroPlanilha("Planilha grande demais.");
    mapa.set(nome, () => {
      if (buf.readUInt32LE(local) !== 0x04034b50) throw new ErroPlanilha("Planilha .xlsx corrompida.");
      const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const dados = buf.subarray(ini, ini + tamComp);
      if (metodo === 0) return dados;
      if (metodo === 8) return inflateRawSync(dados, { maxOutputLength: Math.max(tam, 1) });
      throw new ErroPlanilha("Compactação da planilha não suportada.");
    });
  }
  return mapa;
}

function decodificarXml(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
      const k = e.toLowerCase();
      if (k === "amp") return "&";
      if (k === "lt") return "<";
      if (k === "gt") return ">";
      if (k === "quot") return '"';
      if (k === "apos") return "'";
      const n = k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    })
    .replace(/_x([0-9A-F]{4})_/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

/** Texto de um <si> ou <is>: junta os <t>, sem a parte fonética (<rPh>). */
function textoRico(xml: string): string {
  const sem = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let r = "";
  for (const m of sem.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) r += m[1] ?? "";
  return decodificarXml(r);
}

function atributo(attrs: string, nome: string): string | undefined {
  return attrs.match(new RegExp(`(?:^|\\s)${nome}="([^"]*)"`))?.[1];
}

function lerXlsx(buf: Buffer): string[][] {
  const zip = arquivosZip(buf);
  const ler = (n: string) => zip.get(n)?.().toString("utf8");
  const wb = ler("xl/workbook.xml");
  if (!wb) throw new ErroPlanilha("Planilha .xlsx sem pasta de trabalho.");
  const primeira = wb.match(/<sheet\b([^>]*)\/?>/);
  const rid = primeira ? atributo(primeira[1], "r:id") : undefined;
  let caminho = "xl/worksheets/sheet1.xml";
  const rels = ler("xl/_rels/workbook.xml.rels");
  if (rid && rels) {
    for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
      if (atributo(m[1], "Id") !== rid) continue;
      const alvo = atributo(m[1], "Target") ?? "";
      caminho = alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, "")}`;
    }
  }
  const sheet = ler(caminho);
  if (!sheet) throw new ErroPlanilha("Planilha .xlsx sem a primeira aba.");
  const sst = ler("xl/sharedStrings.xml");
  const compartilhadas = sst ? [...sst.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => textoRico(m[1] ?? "")) : [];

  const linhas: string[][] = [];
  let proximaLinha = 0;
  for (const rm of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rAttr = atributo(rm[1], "r");
    const li = rAttr ? Number(rAttr) - 1 : proximaLinha;
    proximaLinha = li + 1;
    const linha: string[] = [];
    let proximaCol = 0;
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = atributo(cm[1], "r");
      const ci = ref ? colunaDeRef(ref) : proximaCol;
      proximaCol = ci + 1;
      const t = atributo(cm[1], "t") ?? "n";
      const corpo = cm[2] ?? "";
      const v = corpo.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let texto = "";
      if (t === "s") texto = compartilhadas[Number(v)] ?? "";
      else if (t === "inlineStr") texto = textoRico(corpo.match(/<is>([\s\S]*?)<\/is>/)?.[1] ?? "");
      else if (t === "b") texto = v === "1" ? "Sim" : "Não";
      else if (t === "e") texto = "";
      else if (t === "str") texto = decodificarXml(v ?? "");
      else texto = v != null && v !== "" ? numeroTexto(Number(v)) : "";
      while (linha.length < ci) linha.push("");
      linha[ci] = texto;
    }
    while (linhas.length < li) linhas.push([]);
    linhas[li] = linha;
  }
  return linhas;
}

// ---------------------------------------------------------------- XLS (CFB + BIFF8)

const FIM_CADEIA = 0xfffffffe;

function fluxoXls(buf: Buffer): Buffer {
  const shiftSetor = buf.readUInt16LE(30);
  const shiftMini = buf.readUInt16LE(32);
  if (shiftSetor !== 9 && shiftSetor !== 12) throw new ErroPlanilha("Planilha .xls corrompida.");
  const tamSetor = 1 << shiftSetor;
  const tamMini = 1 << shiftMini;
  const setor = (n: number) => buf.subarray(tamSetor * (n + 1), tamSetor * (n + 2));
  const totalSetores = Math.floor(buf.length / tamSetor);

  // DIFAT → setores da FAT
  const setoresFat: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = buf.readUInt32LE(76 + i * 4);
    if (s < totalSetores) setoresFat.push(s);
  }
  let difat = buf.readUInt32LE(68);
  for (let guarda = 0; difat < totalSetores && guarda < totalSetores; guarda++) {
    const d = setor(difat);
    for (let i = 0; i < tamSetor / 4 - 1; i++) {
      const s = d.readUInt32LE(i * 4);
      if (s < totalSetores) setoresFat.push(s);
    }
    difat = d.readUInt32LE(tamSetor - 4);
  }
  const fat: number[] = [];
  for (const s of setoresFat) {
    const d = setor(s);
    for (let i = 0; i < tamSetor / 4; i++) fat.push(d.readUInt32LE(i * 4));
  }
  const cadeia = (inicio: number, tabela: number[], limite: number): number[] => {
    const r: number[] = [];
    for (let s = inicio; s !== FIM_CADEIA && s < tabela.length; s = tabela[s]) {
      r.push(s);
      if (r.length > limite) throw new ErroPlanilha("Planilha .xls corrompida.");
    }
    return r;
  };
  const lerFluxo = (inicio: number, tam: number) =>
    Buffer.concat(cadeia(inicio, fat, totalSetores).map(setor)).subarray(0, tam);

  // diretório
  const dir = lerFluxo(buf.readUInt32LE(48), Number.MAX_SAFE_INTEGER);
  const entradas: { nome: string; tipo: number; inicio: number; tam: number }[] = [];
  for (let p = 0; p + 128 <= dir.length; p += 128) {
    const nLen = dir.readUInt16LE(p + 64);
    const nome = dir.toString("utf16le", p, p + Math.max(0, nLen - 2));
    entradas.push({ nome, tipo: dir[p + 66], inicio: dir.readUInt32LE(p + 116), tam: dir.readUInt32LE(p + 120) });
  }
  const raiz = entradas.find((e) => e.tipo === 5);
  const wb = entradas.find((e) => e.tipo === 2 && (e.nome === "Workbook" || e.nome === "Book"));
  if (!wb || !raiz) throw new ErroPlanilha("Planilha .xls sem pasta de trabalho.");
  if (wb.nome === "Book") throw new ErroPlanilha("Formato .xls muito antigo (Excel 95). Salve a planilha como .xlsx.");
  if (wb.tam > LIMITE_DESCOMPACTADO) throw new ErroPlanilha("Planilha grande demais.");

  const corte = buf.readUInt32LE(56);
  if (wb.tam >= corte) return lerFluxo(wb.inicio, wb.tam);
  // fluxo pequeno: fica no mini fluxo (dentro do fluxo da raiz)
  const miniFat: number[] = [];
  for (const s of cadeia(buf.readUInt32LE(60), fat, totalSetores)) {
    const d = setor(s);
    for (let i = 0; i < tamSetor / 4; i++) miniFat.push(d.readUInt32LE(i * 4));
  }
  const mini = lerFluxo(raiz.inicio, raiz.tam);
  return Buffer.concat(cadeia(wb.inicio, miniFat, miniFat.length).map((s) => mini.subarray(s * tamMini, (s + 1) * tamMini))).subarray(0, wb.tam);
}

/** Leitor sobre o registro SST e seus CONTINUE: atravessa os pedaços; texto partido recomeça com novo byte de opções. */
class LeitorPartes {
  private i = 0;
  private p = 0;
  private partes: Buffer[];
  // sem "constructor(private partes)": o teste do pipeline roda com node --experimental-strip-types, que não aceita
  constructor(partes: Buffer[]) {
    this.partes = partes;
  }
  private ajustar() {
    while (this.i < this.partes.length && this.p >= this.partes[this.i].length) {
      this.i++;
      this.p = 0;
    }
    if (this.i >= this.partes.length) throw new ErroPlanilha("Planilha .xls corrompida.");
  }
  u8() {
    this.ajustar();
    return this.partes[this.i][this.p++];
  }
  u16() {
    return this.u8() | (this.u8() << 8);
  }
  u32() {
    return (this.u16() | (this.u16() << 16)) >>> 0;
  }
  pular(n: number) {
    for (let k = 0; k < n; k++) this.u8();
  }
  texto(cch: number, alto: boolean): string {
    let r = "";
    let largo = alto;
    for (let k = 0; k < cch; k++) {
      if (this.i < this.partes.length && this.p >= this.partes[this.i].length) {
        this.i++;
        this.p = 0;
        largo = (this.u8() & 1) === 1;
      }
      r += String.fromCharCode(largo ? this.u16() : this.u8());
    }
    return r;
  }
}

function lerSst(partes: Buffer[]): string[] {
  const l = new LeitorPartes(partes);
  l.u32(); // total de referências
  const unicas = l.u32();
  const r: string[] = [];
  for (let k = 0; k < unicas; k++) {
    const cch = l.u16();
    const op = l.u8();
    const runs = op & 0x08 ? l.u16() : 0;
    const ext = op & 0x04 ? l.u32() : 0;
    r.push(l.texto(cch, (op & 1) === 1));
    l.pular(runs * 4 + ext);
  }
  return r;
}

/** XLUnicodeString de registro simples (LABEL, STRING): contagem u16, opções, caracteres. */
function textoRegistro(d: Buffer, p: number): string {
  const cch = d.readUInt16LE(p);
  const op = d[p + 2];
  let q = p + 3;
  if (op & 0x08) q += 2;
  if (op & 0x04) q += 4;
  return op & 1 ? d.toString("utf16le", q, q + cch * 2) : d.toString("latin1", q, q + cch);
}

function rk(v: number): number {
  let n: number;
  if (v & 0x02) n = v >> 2;
  else {
    const b = Buffer.alloc(8);
    b.writeUInt32LE((v & 0xfffffffc) >>> 0, 4);
    n = b.readDoubleLE(0);
  }
  return v & 0x01 ? n / 100 : n;
}

function lerXls(buf: Buffer): string[][] {
  const wb = fluxoXls(buf);
  const registros = function* (de: number) {
    for (let p = de; p + 4 <= wb.length; ) {
      const tipo = wb.readUInt16LE(p);
      const tam = wb.readUInt16LE(p + 2);
      yield { tipo, d: wb.subarray(p + 4, p + 4 + tam) };
      p += 4 + tam;
    }
  };

  // globais: SST e posição da primeira aba de dados
  let sst: string[] = [];
  let inicioAba = -1;
  const it = registros(0);
  let pendente = it.next();
  let primeiro = true;
  while (!pendente.done) {
    const { tipo, d } = pendente.value;
    if (primeiro) {
      if (tipo !== 0x0809 || d.readUInt16LE(0) !== 0x0600) throw new ErroPlanilha("Formato .xls antigo não suportado. Salve a planilha como .xlsx.");
      primeiro = false;
    }
    if (tipo === 0x002f) throw new ErroPlanilha("A planilha está protegida por senha. Remova a senha e tente de novo.");
    if (tipo === 0x0085 && inicioAba < 0 && d[5] === 0) inicioAba = d.readUInt32LE(0);
    if (tipo === 0x00fc) {
      const partes = [d];
      pendente = it.next();
      while (!pendente.done && pendente.value.tipo === 0x003c) {
        partes.push(pendente.value.d);
        pendente = it.next();
      }
      sst = lerSst(partes);
      continue;
    }
    if (tipo === 0x000a) break; // EOF dos globais
    pendente = it.next();
  }
  if (inicioAba < 0) throw new ErroPlanilha("Planilha .xls sem abas.");

  const linhas: string[][] = [];
  const por = (li: number, ci: number, v: string) => {
    while (linhas.length <= li) linhas.push([]);
    const l = linhas[li];
    while (l.length < ci) l.push("");
    l[ci] = v;
  };
  let formulaTexto: { li: number; ci: number } | null = null;
  for (const { tipo, d } of registros(inicioAba)) {
    if (tipo === 0x000a) break;
    if (tipo === 0x00fd) por(d.readUInt16LE(0), d.readUInt16LE(2), sst[d.readUInt32LE(6)] ?? "");
    else if (tipo === 0x0204) por(d.readUInt16LE(0), d.readUInt16LE(2), textoRegistro(d, 6));
    else if (tipo === 0x0203) por(d.readUInt16LE(0), d.readUInt16LE(2), numeroTexto(d.readDoubleLE(6)));
    else if (tipo === 0x027e) por(d.readUInt16LE(0), d.readUInt16LE(2), numeroTexto(rk(d.readInt32LE(6))));
    else if (tipo === 0x00bd) {
      const li = d.readUInt16LE(0);
      const c0 = d.readUInt16LE(2);
      const n = (d.length - 6) / 6;
      for (let k = 0; k < n; k++) por(li, c0 + k, numeroTexto(rk(d.readInt32LE(4 + k * 6 + 2))));
    } else if (tipo === 0x0205) {
      if (d[7] === 0) por(d.readUInt16LE(0), d.readUInt16LE(2), d[6] ? "Sim" : "Não");
    } else if (tipo === 0x0006) {
      const li = d.readUInt16LE(0);
      const ci = d.readUInt16LE(2);
      if (d.readUInt16LE(12) !== 0xffff) por(li, ci, numeroTexto(d.readDoubleLE(6)));
      else if (d[6] === 0) formulaTexto = { li, ci }; // texto vem no registro STRING seguinte
      else if (d[6] === 1) por(li, ci, d[8] ? "Sim" : "Não");
    } else if (tipo === 0x0207 && formulaTexto) {
      por(formulaTexto.li, formulaTexto.ci, textoRegistro(d, 0));
      formulaTexto = null;
    }
  }
  return linhas;
}
