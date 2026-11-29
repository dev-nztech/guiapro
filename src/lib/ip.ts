/**
 * IP do cliente atrás do proxy reverso.
 *
 * O primeiro valor de X-Forwarded-For é escrito pelo próprio cliente e pode ser forjado
 * (um atacante trocaria de "IP" a cada tentativa e escaparia do bloqueio). Por isso:
 * 1. X-Real-IP, que o nginx define com $remote_addr (o cliente não consegue mudar);
 * 2. senão, o ÚLTIMO valor de X-Forwarded-For, o que o proxy acrescentou;
 * 3. senão, "local" (acesso direto, sem proxy: desenvolvimento).
 */
export function ipDoCliente(h: { get(nome: string): string | null } | undefined | null): string {
  const real = h?.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 45);
  const xff = (h?.get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return (xff.at(-1) ?? "local").slice(0, 45);
}
