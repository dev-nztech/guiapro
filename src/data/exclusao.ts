import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export type Executor = Pick<typeof db, "execute">;

/**
 * Roda consultas "SELECT <id> id, COUNT(*) n ... IN (?) GROUP BY ..." para uma lista de ids e monta
 * id → { chave: quantidade }. As consultas são textos fixos do código (nada vem do usuário); os ids
 * entram como parâmetros e já devem estar filtrados pelo escritório de quem pede.
 */
export async function contarPorConsultas<K extends string>(consultas: Record<K, string>, ids: number[], executor: Executor = db): Promise<Map<number, Partial<Record<K, number>>>> {
  const mapa = new Map<number, Partial<Record<K, number>>>(ids.map((id) => [id, {}]));
  if (!ids.length) return mapa;
  const lista = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  for (const [chave, consulta] of Object.entries(consultas) as [K, string][]) {
    const [antes, depois] = consulta.split("(?)");
    const [linhas] = (await executor.execute(sql`${sql.raw(antes)}(${lista})${sql.raw(depois)}`)) as unknown as [{ id: number; n: number }[]];
    for (const l of linhas) {
      const v = mapa.get(Number(l.id));
      if (v) v[chave] = Number(l.n);
    }
  }
  return mapa;
}
