/**
 * Texto de um CSV enviado: UTF-8 (com ou sem BOM) ou, se não for UTF-8 válido, Windows-1252,
 * que é o que o Excel grava em "CSV (separado por vírgulas)" no Windows em português.
 */
export function decodificarCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Leitor de CSV simples: detecta ";" ou ",", respeita aspas e remove BOM. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, "");
  const primeira = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) ? ";" : ",";
  const linhas: string[][] = [];
  let campo = "";
  let linha: string[] = [];
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo);
      if (linha.some((x) => x.trim() !== "")) linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some((x) => x.trim() !== "")) linhas.push(linha);
  return linhas;
}

/**
 * Célula de CSV para exportação (separador ";"), à prova de injeção de fórmula:
 * texto que começa com =, +, -, @, tab ou CR ganha um apóstrofo na frente, para o
 * Excel/LibreOffice não executar como fórmula (ex.: =HYPERLINK(...) vindo de um cadastro).
 */
export function celulaCsv(v: unknown): string {
  const x = v == null ? "" : String(v);
  const seguro = /^[=+\-@\t\r]/.test(x) || /^\s+[=+\-@]/.test(x) ? `'${x}` : x;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}
