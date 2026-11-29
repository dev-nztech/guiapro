// Formulários flexíveis de solicitação: validação das respostas do cliente (puro, testado).

export type TipoCampo = "texto" | "texto_longo" | "numero" | "data" | "opcoes" | "sim_nao";
export interface Campo { rotulo: string; tipo: TipoCampo; obrigatorio: boolean; opcoes?: string[] }
export const TIPOS_CAMPO: Record<TipoCampo, string> = { texto: "Texto curto", texto_longo: "Texto longo", numero: "Número", data: "Data", opcoes: "Lista de opções", sim_nao: "Sim / Não" };

/** Normaliza o que o escritório montou: tira campos sem rótulo, limita tamanhos, opções sem repetição. */
export function limparCampos(bruto: unknown): Campo[] {
  if (!Array.isArray(bruto)) return [];
  return bruto
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      const tipo = (Object.keys(TIPOS_CAMPO).includes(String(o.tipo)) ? o.tipo : "texto") as TipoCampo;
      const opcoes = tipo === "opcoes" ? [...new Set((Array.isArray(o.opcoes) ? o.opcoes : String(o.opcoes ?? "").split("\n")).map((x) => String(x).trim().slice(0, 100)).filter(Boolean))].slice(0, 30) : undefined;
      return { rotulo: String(o.rotulo ?? "").trim().slice(0, 120), tipo, obrigatorio: Boolean(o.obrigatorio), ...(opcoes ? { opcoes } : {}) };
    })
    .filter((c) => c.rotulo && (c.tipo !== "opcoes" || (c.opcoes?.length ?? 0) > 0))
    .slice(0, 40);
}

/** Confere as respostas (campo_<i>) e devolve as respostas legíveis ou os erros por campo. */
export function validarRespostas(campos: Campo[], valor: (i: number) => string): { respostas: { rotulo: string; valor: string }[]; erros: Record<string, string> } {
  const respostas: { rotulo: string; valor: string }[] = [];
  const erros: Record<string, string> = {};
  campos.forEach((c, i) => {
    let v = valor(i).trim().slice(0, c.tipo === "texto_longo" ? 5000 : 500);
    if (!v) {
      if (c.obrigatorio) erros[`campo_${i}`] = "Obrigatório";
      respostas.push({ rotulo: c.rotulo, valor: "" });
      return;
    }
    if (c.tipo === "numero" && !/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+([.,]\d+)?$/.test(v)) erros[`campo_${i}`] = "Número inválido";
    if (c.tipo === "data") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) erros[`campo_${i}`] = "Data inválida";
      else v = `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
    }
    if (c.tipo === "opcoes" && !c.opcoes?.includes(v)) erros[`campo_${i}`] = "Escolha uma opção";
    if (c.tipo === "sim_nao" && v !== "Sim" && v !== "Não") erros[`campo_${i}`] = "Escolha Sim ou Não";
    respostas.push({ rotulo: c.rotulo, valor: v });
  });
  return { respostas, erros };
}

export const respostasEmTexto = (r: { rotulo: string; valor: string }[]) => r.map((x) => `${x.rotulo}: ${x.valor || "—"}`).join("\n");
