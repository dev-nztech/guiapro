// Regras de vencimento de certificados digitais (puras, testadas em certificados.test.ts)
// e leitura dos dados públicos de um arquivo .cer/.crt/.pem (sem senha, sem chave privada).
import { X509Certificate } from "node:crypto";
import { certificadosDoPfx } from "./pkcs12";

export const LIMITES_PADRAO = [30, 15, 5];

/** "30, 15,5" -> [30, 15, 5] (sem repetidos, do maior para o menor, 1 a 365). */
export function lerLimites(txt: string | null | undefined): number[] {
  const ns = [...new Set(String(txt ?? "").split(/[,;\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 365))];
  return ns.length ? ns.sort((a, b) => b - a) : LIMITES_PADRAO;
}

/** Dias corridos de `hoje` até `data` (negativo = já venceu). Datas ISO AAAA-MM-DD. */
export function diasAte(hoje: string, data: string): number {
  return Math.round((Date.parse(data + "T00:00:00Z") - Date.parse(hoje + "T00:00:00Z")) / 86_400_000);
}

export type SituacaoCert = "vencido" | "critico" | "atencao" | "ok" | "renovado";

export function situacao(dias: number, renovado: boolean, limites = LIMITES_PADRAO): SituacaoCert {
  if (renovado) return "renovado";
  if (dias < 0) return "vencido";
  if (dias <= Math.min(...limites)) return "critico";
  if (dias <= Math.max(...limites)) return "atencao";
  return "ok";
}

/**
 * Qual aviso mandar hoje: o menor limite já alcançado que ainda não foi avisado.
 * 0 = aviso de "venceu". null = nada a fazer.
 */
export function avisoDevido(dias: number, limites: number[], ultimoAvisoDias: number | null, renovado = false): number | null {
  if (renovado) return null;
  const alcancado = dias < 0 ? 0 : [...limites].sort((a, b) => a - b).find((l) => dias <= l);
  if (alcancado === undefined) return null;
  if (ultimoAvisoDias !== null && ultimoAvisoDias <= alcancado) return null;
  return alcancado;
}

export interface DadosCertificado {
  titular: string;
  documento: string | null;
  tipo: "e-CNPJ A1" | "e-CPF A1" | "Outro";
  emissora: string | null;
  numeroSerie: string;
  validoDe: string;
  validoAte: string;
}

function campo(dn: string, chave: string): string | null {
  for (const linha of dn.split(/\n/)) {
    const [k, ...v] = linha.split("=");
    if (k?.trim() === chave) return v.join("=").trim();
  }
  return null;
}

/** Lê um certificado público (PEM ou DER). Padrão ICP-Brasil: CN = "NOME:CNPJ" ou "NOME:CPF". */
export function lerCertificadoPublico(buf: Buffer): DadosCertificado {
  let x: X509Certificate;
  try {
    x = new X509Certificate(buf);
  } catch {
    throw new Error("Não consegui ler o certificado. Envie o .pfx/.p12 (com a senha) ou o arquivo público (.cer, .crt, .pem).");
  }
  const cn = campo(x.subject, "CN") ?? x.subject.split("\n")[0] ?? "";
  const m = cn.match(/^(.*?):(\d{11}|\d{14})$/);
  const documento = m ? m[2] : null;
  const iso = (d: string) => new Date(d).toISOString().slice(0, 10);
  return {
    titular: (m ? m[1] : cn).trim().slice(0, 200) || "Titular não identificado",
    documento,
    tipo: documento?.length === 14 ? "e-CNPJ A1" : documento?.length === 11 ? "e-CPF A1" : "Outro",
    emissora: campo(x.issuer, "CN")?.slice(0, 120) ?? null,
    numeroSerie: x.serialNumber.slice(0, 80),
    validoDe: iso(x.validFrom),
    validoAte: iso(x.validTo),
  };
}

/** Entre os certificados de um .pfx (titular + cadeia da AC), o do titular: não é AC; de preferência no padrão ICP-Brasil "NOME:DOCUMENTO". */
export function escolherCertificadoTitular(ders: Buffer[]): Buffer {
  const lidos = ders.map((d) => {
    try {
      return { d, x: new X509Certificate(d) };
    } catch {
      return null;
    }
  }).filter((v): v is { d: Buffer; x: X509Certificate } => v !== null);
  if (!lidos.length) throw new Error("O .pfx não tem certificado legível.");
  const finais = lidos.filter((v) => !v.x.ca);
  const icp = finais.find((v) => /:(\d{11}|\d{14})$/m.test(campo(v.x.subject, "CN") ?? ""));
  return (icp ?? finais[0] ?? lidos[0]).d;
}

/** Lê um .pfx/.p12 com a senha e devolve os dados do certificado do titular. Erro com mensagem amigável se a senha não confere. */
export function lerCertificadoPfx(arquivo: Buffer, senha: string): DadosCertificado {
  return lerCertificadoPublico(escolherCertificadoTitular(certificadosDoPfx(arquivo, senha)));
}

export const ehPfx = (nome: string) => /\.(pfx|p12)$/i.test(nome);
