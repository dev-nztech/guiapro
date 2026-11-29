/**
 * Confere se o conteúdo do arquivo bate com o tipo declarado pelo navegador.
 * O tipo (MIME) vem do cliente e pode ser falsificado: um HTML com script enviado
 * como "application/pdf" é recusado aqui, antes de ir para o disco.
 */

const comeca = (b: Uint8Array, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);

function texto(b: Uint8Array, n = 8192): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(b.subarray(0, n));
}

/** Texto "limpo": sem bytes nulos e sem marcação que o navegador executaria. */
function textoSeguro(b: Uint8Array): boolean {
  const amostra = b.subarray(0, 8192);
  if (amostra.includes(0)) return false;
  const t = texto(b).replace(/^﻿/, "").trimStart().toLowerCase();
  return !/^<(!doctype\s+html|html|head|body|script|svg|iframe|object|embed)\b/.test(t) && !/<script\b/.test(t);
}

/** Devolve null se o conteúdo é compatível com o tipo; senão, a mensagem de erro. */
export function conferirAssinatura(b: Uint8Array, mime: string): string | null {
  const ok = (() => {
    switch (mime) {
      case "application/pdf":
        return texto(b, 1024).includes("%PDF-");
      case "image/png":
        return comeca(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
      case "image/jpeg":
        return comeca(b, 0xff, 0xd8, 0xff);
      case "application/zip":
      case "application/x-zip-compressed":
      case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
        return comeca(b, 0x50, 0x4b, 0x03, 0x04) || comeca(b, 0x50, 0x4b, 0x05, 0x06);
      case "application/msword":
      case "application/vnd.ms-excel":
        return comeca(b, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
      case "application/xml":
      case "text/xml":
        return textoSeguro(b) && texto(b, 512).replace(/^﻿/, "").trimStart().startsWith("<");
      case "text/plain":
        return textoSeguro(b);
      default:
        return false;
    }
  })();
  return ok ? null : "O conteúdo do arquivo não corresponde ao tipo informado.";
}
