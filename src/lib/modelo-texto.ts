// Texto dos modelos de e-mail: funções puras (testáveis sem banco).
// Variáveis: {empresa} {obrigacao} {competencia} {vencimento} {comentario} {departamento} {lista}
// Uma linha que só tem variáveis vazias some do e-mail (ex.: "Vencimento: {vencimento}." sem vencimento).
export type TipoModelo = "guia" | "guias_agrupadas";

export const variaveisModelo: Record<TipoModelo, string[]> = {
  guia: ["empresa", "obrigacao", "competencia", "vencimento", "comentario", "departamento"],
  guias_agrupadas: ["empresa", "departamento", "lista"],
};

export const modelosPadrao: Record<TipoModelo, { assunto: string; corpo: string }> = {
  guia: {
    assunto: "{obrigacao} – {competencia} – {empresa}",
    corpo: [
      "Olá,",
      "",
      "Segue em anexo: {obrigacao}, competência {competencia}.",
      "Vencimento: {vencimento}.",
      "{comentario}",
      "",
      "Qualquer dúvida, é só responder este e-mail.",
    ].join("\n"),
  },
  guias_agrupadas: {
    assunto: "{departamento} – documentos de {empresa}",
    corpo: ["Olá,", "", "Seguem em anexo:", "{lista}", "", "Qualquer dúvida, é só responder este e-mail."].join("\n"),
  },
};

const RE = /\{(\w+)\}/g;

export function aplicarModelo(texto: string, vars: Record<string, string | null | undefined>): string {
  return texto
    .split("\n")
    .flatMap((linha) => {
      const nomes = [...linha.matchAll(RE)].map((m) => m[1]);
      if (nomes.length && nomes.every((n) => !vars[n])) return [];
      return [linha.replace(RE, (_, n: string) => (n in vars ? (vars[n] ?? "") : `{${n}}`))];
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

