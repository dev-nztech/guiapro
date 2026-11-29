// Feriados nacionais pela BrasilAPI (pública e gratuita). Estaduais e municipais: cadastro manual.
import { sql } from "drizzle-orm";
import { db, t } from "../src/db";

export async function importarFeriadosNacionais(ano: number): Promise<number> {
  const r = await fetch(`https://brasilapi.com.br/api/feriados/v1/${ano}`);
  if (!r.ok) throw new Error(`BrasilAPI respondeu ${r.status} para ${ano}`);
  const lista = (await r.json()) as { date: string; name: string; type: string }[];
  const nacionais = lista.filter((f) => f.type === "national");
  if (!nacionais.length) return 0;
  await db
    .insert(t.feriados)
    .values(nacionais.map((f) => ({ data: f.date, abrangencia: "nacional" as const, descricao: f.name.slice(0, 120) })))
    .onDuplicateKeyUpdate({ set: { descricao: sql`values(descricao)` } });
  return nacionais.length;
}
