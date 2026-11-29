// Telefones brasileiros no formato do WhatsApp (E.164 sem o "+"): 55 + DDD + número.

/** "(14) 99999-1234" -> "5514999991234". Devolve null se não parecer celular/fixo brasileiro válido. */
export function normalizarTelefone(txt: string): string | null {
  let d = txt.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1); // 0 + DDD (discagem nacional)
  if (d.length === 10 || d.length === 11) d = "55" + d;
  if (!/^55[1-9]\d\d{8,9}$/.test(d)) return null;
  const ddd = Number(d.slice(2, 4));
  if (ddd < 11) return null;
  return d;
}

export function formatarTelefone(e164: string): string {
  const d = e164.replace(/\D/g, "");
  if (!d.startsWith("55") || d.length < 12) return e164;
  const ddd = d.slice(2, 4), n = d.slice(4);
  return n.length === 9 ? `(${ddd}) ${n.slice(0, 5)}-${n.slice(5)}` : `(${ddd}) ${n.slice(0, 4)}-${n.slice(4)}`;
}
