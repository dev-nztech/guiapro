// Rotinas agendadas (cron). Cada script chama executarRotina(), que:
//  1) respeita a PAUSA definida na tela (exceto quando foi pedida pelo "Rodar agora");
//  2) pega uma trava no MySQL (GET_LOCK) para nunca rodar duas cópias ao mesmo tempo,
//     nem entre contêineres, nem junto com o botão equivalente na tela;
//  3) grava a execução em rotinas_execucoes (rodando → ok / erro / pulada / pausada) e liga ao pedido da tela;
//  4) em erro, manda e-mail aos destinatários de alerta e sai com código 1 (o cron/log registra).
// O vigia (scripts/vigia.ts, a cada minuto) executa os pedidos "Rodar agora", avisa atrasos e marca o sinal de vida.
// Sem "server-only": roda fora do Next, via tsx.
import { hostname } from "node:os";
import { and, asc, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { db, pool, t } from "@/db";
import { enviarGuia, smtpConfigurado } from "./email";
import { ROTINAS, rotinasAtrasadas } from "./rotinas-agenda";

export { ROTINAS, rotinasAtrasadas, type InfoRotina } from "./rotinas-agenda";

/** O vigia roda a cada minuto; sem sinal há mais que isso, o contêiner de rotinas está parado. */
export const VIGIA_PARADO_MIN = 5;

/**
 * Executa fn segurando uma trava nomeada no MySQL. Se outra sessão já segura a trava,
 * não executa e devolve { rodou: false }. A trava some sozinha se o processo morrer
 * (é da conexão), então não existe "trava presa".
 */
export async function comTravaBanco<T>(nome: string, fn: () => Promise<T>): Promise<{ rodou: true; valor: T } | { rodou: false }> {
  const conn = await pool.getConnection();
  try {
    const [linhas] = await conn.query("SELECT GET_LOCK(?, 0) AS ok", [`prazos:${nome}`]);
    if (Number((linhas as { ok: number | null }[])[0]?.ok) !== 1) return { rodou: false };
    try {
      return { rodou: true, valor: await fn() };
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [`prazos:${nome}`]).catch(() => undefined);
    }
  } finally {
    conn.release();
  }
}

// ---------- configuração e destinatários dos avisos ----------

export async function configRotinas() {
  const [c] = await db.select().from(t.rotinasConfig).where(eq(t.rotinasConfig.id, 1)).limit(1);
  return c ?? { id: 1, alertaEmails: null, alertaErro: true, alertaAtraso: true, vigiaDesde: null, vigiaEm: null };
}

/** E-mails da tela (Sistema › Rotinas › Avisos); se vazio, a variável ALERTA_EMAIL do servidor. */
export async function destinatariosAlerta(): Promise<string[]> {
  const c = await configRotinas().catch(() => null);
  const lista = (c?.alertaEmails || process.env.ALERTA_EMAIL || "").split(/[;,\s]+/).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  return [...new Set(lista)];
}

async function avisar(assunto: string, texto: string) {
  const para = await destinatariosAlerta();
  if (!para.length || !smtpConfigurado()) return;
  const url = (process.env.APP_URL || process.env.AUTH_URL || "").replace(/\/$/, "");
  await enviarGuia({ para, assunto: `[GuiaPro] ${assunto}`, texto: `${texto}${url ? `\n\nVer: ${url}/rotinas` : ""}\n\nServidor: ${hostname()}`, anexos: [] }).catch((e) =>
    console.error("Também falhou o e-mail de aviso:", (e as Error).message),
  );
}

const agoraBr = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

// ---------- pausa ----------

/** Pausa ativa (dentro do prazo). Pausa vencida é apagada aqui: a rotina retoma sozinha. */
export async function pausaAtiva(rotina: string) {
  await db.delete(t.rotinasPausas).where(and(eq(t.rotinasPausas.rotina, rotina), lte(t.rotinasPausas.ate, new Date())));
  const [p] = await db.select().from(t.rotinasPausas).where(eq(t.rotinasPausas.rotina, rotina)).limit(1);
  return p ?? null;
}

export async function pausasAtivas() {
  await db.delete(t.rotinasPausas).where(lte(t.rotinasPausas.ate, new Date()));
  return db.select().from(t.rotinasPausas).orderBy(asc(t.rotinasPausas.ate));
}

// ---------- execução ----------

/**
 * Ponto de entrada dos scripts do cron. fn devolve um resumo em texto (vai para o log e para a tela).
 * Códigos de saída: 0 = ok, pulada ou pausada; 1 = erro.
 * ROTINA_MANUAL=1 (definido pelo vigia no "Rodar agora") ignora a pausa: foi pedido de propósito.
 */
export async function executarRotina(rotina: string, fn: () => Promise<string>): Promise<void> {
  const inicio = Date.now();
  const carimbo = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const manual = process.env.ROTINA_MANUAL === "1";
  let execId: number | null = null;
  try {
    const [ins] = await db.insert(t.rotinasExecucoes).values({ rotina, status: "rodando", host: hostname().slice(0, 80) });
    execId = (ins as unknown as { insertId: number }).insertId;
    // liga ao pedido "Rodar agora" que o vigia acabou de iniciar
    if (manual) {
      const [ped] = await db.select({ id: t.rotinasPedidos.id }).from(t.rotinasPedidos).where(and(eq(t.rotinasPedidos.rotina, rotina), eq(t.rotinasPedidos.status, "iniciado"), isNull(t.rotinasPedidos.execucaoId))).orderBy(asc(t.rotinasPedidos.id)).limit(1);
      if (ped) await db.update(t.rotinasPedidos).set({ execucaoId: execId }).where(eq(t.rotinasPedidos.id, ped.id));
    }
    if (!manual) {
      const p = await pausaAtiva(rotina);
      if (p) {
        const ate = p.ate.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
        await db.update(t.rotinasExecucoes).set({ status: "pausada", fim: new Date(), resumo: `Pausada até ${ate}: ${p.motivo}` }).where(eq(t.rotinasExecucoes.id, execId));
        console.log(`[${carimbo()}] ${rotina}: PAUSADA até ${ate} (${p.motivo})`);
        return;
      }
    }
    const r = await comTravaBanco(`rotina:${rotina}`, fn);
    const seg = ((Date.now() - inicio) / 1000).toFixed(1);
    if (!r.rodou) {
      await db.update(t.rotinasExecucoes).set({ status: "pulada", fim: new Date(), resumo: "Outra execução desta rotina ainda estava rodando." }).where(eq(t.rotinasExecucoes.id, execId));
      console.log(`[${carimbo()}] ${rotina}: PULADA (outra execução em andamento)`);
      return;
    }
    const resumo = `${manual ? "[Rodar agora] " : ""}${r.valor}`;
    await db.update(t.rotinasExecucoes).set({ status: "ok", fim: new Date(), resumo: resumo.slice(0, 1000) }).where(eq(t.rotinasExecucoes.id, execId));
    console.log(`[${carimbo()}] ${rotina}: OK em ${seg}s — ${resumo}`);
  } catch (e) {
    const msg = (e as Error)?.stack ?? String(e);
    console.error(`[${carimbo()}] ${rotina}: ERRO — ${msg}`);
    process.exitCode = 1;
    if (execId) await db.update(t.rotinasExecucoes).set({ status: "erro", fim: new Date(), erro: msg.slice(0, 5000) }).where(eq(t.rotinasExecucoes.id, execId)).catch(() => undefined);
    const cfg = await configRotinas().catch(() => null);
    if (cfg?.alertaErro !== false)
      await avisar(`Falha na rotina ${ROTINAS[rotina]?.titulo ?? rotina}`, `A rotina "${ROTINAS[rotina]?.titulo ?? rotina}" falhou em ${agoraBr()}.\n\nErro:\n${msg.slice(0, 2000)}`);
  } finally {
    await pool.end().catch(() => undefined);
  }
}

// ---------- situação (tela, saúde e vigia) ----------

const comoData = (v: unknown) => (v instanceof Date ? v : v ? new Date(`${String(v).replace(" ", "T")}Z`) : null);

/** Último sucesso de cada rotina. */
export async function ultimosSucessos(): Promise<Map<string, Date | null>> {
  const sucesso = await db
    .select({ rotina: t.rotinasExecucoes.rotina, quando: sql<Date>`MAX(${t.rotinasExecucoes.fim})` })
    .from(t.rotinasExecucoes)
    .where(eq(t.rotinasExecucoes.status, "ok"))
    .groupBy(t.rotinasExecucoes.rotina);
  return new Map(sucesso.map((s) => [s.rotina, comoData(s.quando)]));
}

/** Para a tela Sistema › Rotinas agendadas. */
export async function situacaoRotinas() {
  const [ultimas, sucesso, pausas, cfg, pedidos] = await Promise.all([
    db.select().from(t.rotinasExecucoes).orderBy(desc(t.rotinasExecucoes.id)).limit(300),
    ultimosSucessos(),
    pausasAtivas(),
    configRotinas(),
    db
      .select({ p: t.rotinasPedidos, quem: t.usuarios.nome, execStatus: t.rotinasExecucoes.status })
      .from(t.rotinasPedidos)
      .leftJoin(t.usuarios, eq(t.usuarios.id, t.rotinasPedidos.pedidoPor))
      .leftJoin(t.rotinasExecucoes, eq(t.rotinasExecucoes.id, t.rotinasPedidos.execucaoId))
      .where(gt(t.rotinasPedidos.pedidoEm, new Date(Date.now() - 7 * 86_400_000)))
      .orderBy(desc(t.rotinasPedidos.id))
      .limit(30),
  ]);
  return { ultimas, sucesso, pausas, cfg, pedidos, atrasadas: rotinasAtrasadas(sucesso, cfg.vigiaDesde) };
}

/** Para /api/saude e a faixa de aviso: banco, vigia e atrasos (pausadas de propósito não derrubam a saúde). */
export async function saudeRotinas() {
  const [cfg, sucesso, pausas] = await Promise.all([configRotinas(), ultimosSucessos(), pausasAtivas()]);
  const vigiaMin = cfg.vigiaEm ? (Date.now() - cfg.vigiaEm.getTime()) / 60_000 : null;
  const vigiaOk = vigiaMin !== null && vigiaMin <= VIGIA_PARADO_MIN;
  const pausadas = new Set(pausas.map((p) => p.rotina));
  const atrasadas = rotinasAtrasadas(sucesso, cfg.vigiaDesde).filter((r) => !pausadas.has(r));
  return { vigiaOk, vigiaMin, atrasadas, pausadas: [...pausadas] };
}

/** Apaga o histórico com mais de N dias (chamado pelo backup diário). */
export async function limparHistoricoRotinas(dias = 90) {
  await db.delete(t.rotinasExecucoes).where(sql`${t.rotinasExecucoes.inicio} < NOW() - INTERVAL ${dias} DAY`);
  await db.delete(t.rotinasPedidos).where(sql`${t.rotinasPedidos.pedidoEm} < NOW() - INTERVAL ${dias} DAY`);
}

// ---------- vigia (scripts/vigia.ts) ----------

/** Avisa uma vez quando uma rotina atrasa e uma vez quando normaliza. Devolve o que mudou. */
export async function vigiarAtrasos(): Promise<string[]> {
  const cfg = await configRotinas();
  const sucesso = await ultimosSucessos();
  const atrasadas = new Set(rotinasAtrasadas(sucesso, cfg.vigiaDesde));
  const estado = await db.select().from(t.rotinasAlertas);
  const jaAvisadas = new Set(estado.map((e) => e.rotina));
  const mudancas: string[] = [];
  for (const r of atrasadas) {
    if (jaAvisadas.has(r)) continue;
    await db.insert(t.rotinasAlertas).values({ rotina: r, atrasadaDesde: new Date() });
    mudancas.push(`${r} atrasou`);
    if (cfg.alertaAtraso) {
      const ult = sucesso.get(r);
      const pausa = await pausaAtiva(r);
      await avisar(
        `Rotina atrasada: ${ROTINAS[r].titulo}`,
        `A rotina "${ROTINAS[r].titulo}" (${ROTINAS[r].quando}) está sem execução bem-sucedida há mais de ${ROTINAS[r].alertaAposHoras} h.\n` +
          `Último sucesso: ${ult ? ult.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nunca"}.` +
          (pausa ? `\nEla está PAUSADA até ${pausa.ate.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}: ${pausa.motivo}` : "\nConfira o log do contêiner de rotinas (docker compose logs rotinas)."),
      );
    }
  }
  for (const e of estado) {
    if (atrasadas.has(e.rotina)) continue;
    await db.delete(t.rotinasAlertas).where(eq(t.rotinasAlertas.rotina, e.rotina));
    mudancas.push(`${e.rotina} normalizou`);
    if (cfg.alertaAtraso && ROTINAS[e.rotina])
      await avisar(`Rotina normalizada: ${ROTINAS[e.rotina].titulo}`, `A rotina "${ROTINAS[e.rotina].titulo}" voltou a rodar com sucesso (${agoraBr()}).`);
  }
  return mudancas;
}

/** Sinal de vida do vigia (a tela e /api/saude usam para saber se o cron está vivo). */
export async function marcarSinalVigia() {
  await db
    .update(t.rotinasConfig)
    .set({ vigiaEm: new Date(), vigiaDesde: sql`COALESCE(${t.rotinasConfig.vigiaDesde}, CURRENT_TIMESTAMP(3))` })
    .where(eq(t.rotinasConfig.id, 1));
}
