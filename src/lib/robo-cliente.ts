// e-Contínuo: de qual cliente é o documento. Puro (testado em robo-cliente.test.ts).
//
// Regra de ouro: documento de um cliente nunca pode ir para outro. Então só dá "ok" quando há
// exatamente UM cliente possível e nenhum outro cliente cadastrado aparece no documento.
// Qualquer dúvida vira "ambiguo" (conferência humana) ou "nao_encontrado"; nada é enviado.
import { cnpjValido, lerCnpjs, normalizar, trechosDepoisDoRotulo } from "./robo-templates";

export const modosCliente = ["automatico", "rotulo", "codigo"] as const;
export type ModoCliente = (typeof modosCliente)[number];

export interface RegraCliente {
  modo: ModoCliente;
  rotulo: string | null; // rótulo antes do CNPJ/CPF (modo rotulo) ou do código (modo codigo)
  ignorar: string[]; // CNPJs/CPFs que nunca são o cliente (emissor, o próprio escritório)
}

export interface CadastroClientes {
  /** CNPJ/CPF (só dígitos) → ids das empresas com esse documento */
  porDoc: Map<string, number[]>;
  /** código normalizado → ids das empresas com esse código */
  porCodigo: Map<string, number[]>;
}

export interface ResultadoCliente {
  situacao: "ok" | "nao_encontrado" | "ambiguo";
  empresaId: number | null;
  candidatos: number[];
  motivo: string;
}

/** Só letras e números, sem zeros à esquerda: "0012.345-6" e "123456" são o mesmo código. */
export function normalizarCodigo(s: string): string {
  return normalizar(s).replace(/[^A-Z0-9]/g, "").replace(/^0+(?=.)/, "");
}

function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** CNPJs e CPFs válidos do texto (só dígitos), na ordem. CPF só com pontuação, para não confundir com outros números. */
export function documentosNoTexto(texto: string): string[] {
  const out = lerCnpjs(texto);
  for (const m of texto.matchAll(/\b(\d{3})\.(\d{3})\.(\d{3})-(\d{2})\b/g)) {
    const d = m.slice(1).join("");
    if (cpfValido(d) && !out.includes(d)) out.push(d);
  }
  return out;
}

const depoisDoRotulo = (texto: string, rotulo: string) => trechosDepoisDoRotulo(texto, rotulo, 80);

/** Primeiro CNPJ/CPF depois de cada ocorrência do rótulo. */
export function docsDepoisDoRotulo(texto: string, rotulo: string): string[] {
  const out: string[] = [];
  for (const trecho of depoisDoRotulo(texto, rotulo)) {
    const solto = /^\D{0,15}(\d{11}|\d{14})(?!\d)/.exec(trecho)?.[1] ?? null; // sem pontuação, logo após o rótulo
    const d = documentosNoTexto(trecho)[0] ?? (solto && (solto.length === 14 ? cnpjValido(solto) : cpfValido(solto)) ? solto : null);
    if (d && !out.includes(d)) out.push(d);
  }
  return out;
}

/** Primeiro código (letras/números) depois de cada ocorrência do rótulo, já normalizado. */
export function codigosDepoisDoRotulo(texto: string, rotulo: string): string[] {
  const out: string[] = [];
  for (const trecho of depoisDoRotulo(texto, rotulo)) {
    const m = /^[^A-Z0-9]{0,10}([A-Z0-9][A-Z0-9./-]{2,29})/.exec(trecho);
    const c = m ? normalizarCodigo(m[1]) : "";
    if (c.length >= 3 && !out.includes(c)) out.push(c);
  }
  return out;
}

const unicos = (xs: number[]) => [...new Set(xs)];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function decidirCliente(regra: RegraCliente, texto: string, cad: CadastroClientes): ResultadoCliente {
  const ignorar = new Set(regra.ignorar.map((x) => x.replace(/\D/g, "")));
  const docs = documentosNoTexto(texto).filter((d) => !ignorar.has(d));
  const noDocumento = unicos(docs.flatMap((d) => cad.porDoc.get(d) ?? []));
  const r = (situacao: ResultadoCliente["situacao"], candidatos: number[], motivo: string): ResultadoCliente => ({ situacao, empresaId: situacao === "ok" ? candidatos[0] : null, candidatos, motivo });

  if (regra.modo === "automatico") {
    if (!noDocumento.length) return r("nao_encontrado", [], docs.length ? "Nenhum CNPJ/CPF do documento está cadastrado como cliente." : "O documento não tem CNPJ/CPF legível.");
    if (noDocumento.length > 1) return r("ambiguo", noDocumento, `O documento tem CNPJ/CPF de ${plural(noDocumento.length, "cliente cadastrado", "clientes cadastrados")}: não dá para saber de qual é.`);
    return r("ok", noDocumento, "Único CNPJ/CPF de cliente cadastrado no documento.");
  }

  const rotulo = (regra.rotulo ?? "").trim();
  if (!rotulo) return r("nao_encontrado", [], "Regra de identificação sem rótulo configurado.");

  let ids: number[];
  let achado: string;
  if (regra.modo === "rotulo") {
    const achados = docsDepoisDoRotulo(texto, rotulo).filter((d) => !ignorar.has(d));
    if (!achados.length) return r("nao_encontrado", [], `Não encontrei CNPJ/CPF depois de "${rotulo}".`);
    ids = unicos(achados.flatMap((d) => cad.porDoc.get(d) ?? []));
    achado = achados.join(", ");
    if (!ids.length) return r("nao_encontrado", [], `O CNPJ/CPF depois de "${rotulo}" (${achado}) não está cadastrado.`);
  } else {
    const codigos = codigosDepoisDoRotulo(texto, rotulo);
    if (!codigos.length) return r("nao_encontrado", [], `Não encontrei código depois de "${rotulo}".`);
    ids = unicos(codigos.flatMap((c) => cad.porCodigo.get(c) ?? []));
    achado = codigos.join(", ");
    if (!ids.length) return r("nao_encontrado", [], `O código ${achado} não está ligado a nenhum cliente (e-Contínuo › Códigos de clientes).`);
  }
  if (ids.length > 1) return r("ambiguo", ids, `${achado} pertence a ${plural(ids.length, "cliente", "clientes")}: confira o cadastro.`);
  const outros = noDocumento.filter((id) => id !== ids[0]);
  if (outros.length) return r("ambiguo", unicos([...ids, ...outros]), "O documento também cita CNPJ/CPF de outro cliente cadastrado. Se for o emissor ou o escritório, inclua em \"nunca é o cliente\".");
  return r("ok", ids, regra.modo === "rotulo" ? `CNPJ/CPF depois de "${rotulo}".` : `Código ${achado} depois de "${rotulo}".`);
}
