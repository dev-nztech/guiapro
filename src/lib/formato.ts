/** "2026-06-19" → "19/06/26" */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
/** "2026-05-01" → "Mai/2026"; obrigação anual (competência ano_anterior/ano_atual) → "Ano 2026" */
export function competencia(iso: string, ref?: string | null): string {
  const [y, m] = iso.split("-");
  if (ref === "ano_anterior" || ref === "ano_atual") return `Ano ${y}`;
  return `${meses[Number(m) - 1]}/${y}`;
}

/** Só dígitos e letras (aceita CNPJ alfanumérico). */
export function limparDocumento(doc: string): string {
  return doc.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

/** Final do CNPJ (filial + DV): "0001-59" */
export function finalCnpj(doc: string): string {
  const d = limparDocumento(doc);
  return d.length === 14 ? `${d.slice(8, 12)}-${d.slice(12)}` : d.slice(-4);
}

export function formatarDocumento(doc: string): string {
  const d = limparDocumento(doc);
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  return d;
}
