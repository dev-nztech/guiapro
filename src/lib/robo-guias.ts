// e-Contínuo: robô que vigia uma pasta (ex.: onde o sistema contábil salva as guias), lê cada PDF,
// encontra empresa e demanda e, se identificou com segurança, dá a baixa sozinho.
// Pasta em ROBO_PASTA; os arquivos tratados vão para ROBO_PASTA/lidos/AAAA-MM (nada é apagado).
import { mkdir, readdir, readFile, rename, stat } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import type { Sessao } from "@/data/sessao";
import { resolverPermissoes } from "./permissoes";
import { baixarLeitura, registrarLeitura, type Envio } from "./leitor-servico";

/** Sessão técnica do robô: enxerga tudo do escritório; os registros ficam em nome do primeiro administrador. */
export async function sessaoDoRobo(escritorioId: number): Promise<Sessao> {
  const idEnv = Number(process.env.ROBO_USUARIO_ID) || 0;
  const [u] = await db
    .select({ id: t.usuarios.id, nome: t.usuarios.nome })
    .from(t.usuarios)
    .where(and(eq(t.usuarios.escritorioId, escritorioId), eq(t.usuarios.ativo, true), idEnv ? eq(t.usuarios.id, idEnv) : eq(t.usuarios.papel, "admin")))
    .orderBy(asc(t.usuarios.id))
    .limit(1);
  if (!u) throw new Error("Nenhum administrador ativo para o robô registrar as baixas (ou ROBO_USUARIO_ID inválido).");
  return { userId: u.id, escritorioId, nome: `${u.nome} (robô)`, papel: "admin", tipo: "socio", podeDispensar: "nao", perm: resolverPermissoes("admin", "socio", null), restr: { departamentos: [], grupos: [], tags: [] } };
}

export interface ResultadoRobo { lidos: number; baixados: number; pendentes: number; erros: string[] }

const mime = (nome: string) => (nome.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");

export async function processarPasta(escritorioId: number, pasta = process.env.ROBO_PASTA ?? "", opcoes: { baixar?: boolean; envio?: Envio } = {}): Promise<ResultadoRobo> {
  const r: ResultadoRobo = { lidos: 0, baixados: 0, pendentes: 0, erros: [] };
  if (!pasta) { r.erros.push("Defina ROBO_PASTA (pasta vigiada) no .env.local."); return r; }
  let nomes: string[];
  try { nomes = (await readdir(pasta, { withFileTypes: true })).filter((d) => d.isFile() && mime(d.name)).map((d) => d.name).sort(); }
  catch { r.erros.push(`Não consegui abrir a pasta ${pasta}.`); return r; }
  if (!nomes.length) return r;
  const s = await sessaoDoRobo(escritorioId);
  const [cfg] = await db.select({ envio: t.configuracoes.envioPadrao }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  const envio: Envio = opcoes.envio ?? (process.env.ROBO_ENVIO as Envio) ?? cfg?.envio ?? "nao";
  const baixar = opcoes.baixar ?? process.env.ROBO_BAIXAR !== "0";
  const mes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()).slice(0, 7);
  const destino = path.join(pasta, "lidos", mes);
  await mkdir(destino, { recursive: true });
  for (const nome of nomes.slice(0, 200)) {
    const abs = path.join(pasta, nome);
    try {
      // arquivo ainda sendo gravado pelo outro sistema: espera a próxima rodada
      const st = await stat(abs);
      if (Date.now() - st.mtimeMs < 15_000) continue;
      const buf = await readFile(abs);
      const f = new File([buf], nome, { type: "application/pdf" });
      const lido = await registrarLeitura(s, f, "robo");
      if (lido.erro) { r.erros.push(lido.erro); continue; }
      r.lidos++;
      if (baixar && lido.id && lido.demandaId) {
        const b = await baixarLeitura(s, lido.id, lido.demandaId, envio);
        if (b.ok) r.baixados++;
        else { r.pendentes++; r.erros.push(`${nome}: ${b.msg}`); }
      } else r.pendentes++;
      await rename(abs, path.join(destino, `${Date.now()}-${nome}`));
    } catch (e) {
      r.erros.push(`${nome}: ${(e as Error).message}`);
    }
  }
  return r;
}
