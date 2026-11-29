// Criação de processos (a partir de modelo ou em branco) e geração dos recorrentes.
import { and, asc, eq, lte } from "drizzle-orm";
import { db, t } from "@/db";
import { ocorrenciasVencidas, prazoDoPasso, type Frequencia } from "./recorrencia";
import { addDias } from "./prazos";

export interface NovoProcesso {
  escritorioId: number;
  empresaId: number;
  modeloId?: number | null;
  nome?: string | null;
  gestorId: number | null;
  inicio: string;
  previsao?: string | null;
  recorrenteId?: number | null;
  usuarioId: number | null;
  observacoes?: string | null;
}

type PassoModeloRow = typeof t.processoModeloPassos.$inferSelect;

/**
 * Passos do modelo com os sub-modelos já incluídos (logo depois do passo que os chama), renumerando
 * as condições dos caminhos alternativos. Até 3 níveis; um modelo não entra duas vezes no mesmo ramo.
 */
export async function expandirPassos(modeloId: number, nivel = 0, cadeia: number[] = []): Promise<PassoModeloRow[]> {
  const passos = await db.select().from(t.processoModeloPassos).where(eq(t.processoModeloPassos.modeloId, modeloId)).orderBy(asc(t.processoModeloPassos.ordem));
  const saida: PassoModeloRow[] = [];
  const novaOrdem = new Map<number, number>(); // ordem original deste modelo -> posição na lista final (1-based, relativa)
  for (const p of passos) {
    saida.push({ ...p });
    novaOrdem.set(p.ordem, saida.length);
    if (p.subModeloId && nivel < 3 && !cadeia.includes(p.subModeloId) && p.subModeloId !== modeloId) {
      const sub = await expandirPassos(p.subModeloId, nivel + 1, [...cadeia, modeloId]);
      const base = saida.length;
      for (const q of sub) saida.push({ ...q, titulo: `↳ ${q.titulo}`.slice(0, 200), condOrdem: q.condOrdem ? q.condOrdem + base : null });
    }
  }
  // condições do próprio modelo apontam para a nova posição
  return saida.map((p, i) => (p.modeloId === modeloId && p.condOrdem && passos.some((x) => x.id === p.id) ? { ...p, condOrdem: novaOrdem.get(p.condOrdem) ?? null, ordem: i + 1 } : { ...p, ordem: i + 1 }));
}

/** Cria o processo e copia os passos do modelo. Devolve o id, ou null se já existia (recorrente repetido). */
export async function iniciarProcesso(p: NovoProcesso): Promise<number | null> {
  const modelo = p.modeloId
    ? (await db.select().from(t.processoModelos).where(and(eq(t.processoModelos.id, p.modeloId), eq(t.processoModelos.escritorioId, p.escritorioId))))[0]
    : undefined;
  if (p.modeloId && !modelo) throw new Error("Modelo de processo não encontrado.");
  const passosModelo = modelo ? await expandirPassos(modelo.id) : [];
  const nome = (p.nome?.trim() || modelo?.nome || "Processo").slice(0, 150);
  const visivelPortal = modelo?.visivelPortal ?? true;
  const previsao = p.previsao || addDias(p.inicio, modelo?.diasPrevistos ?? 30);

  try {
    return await db.transaction(async (tx) => {
      const [res] = await tx.insert(t.processos).values({
        escritorioId: p.escritorioId,
        empresaId: p.empresaId,
        modeloId: modelo?.id ?? null,
        recorrenteId: p.recorrenteId ?? null,
        nome,
        gestorId: p.gestorId,
        iniciadoEm: p.inicio,
        previsao,
        visivelPortal,
        observacoes: p.observacoes || null,
      });
      const id = (res as unknown as { insertId: number }).insertId;
      if (passosModelo.length)
        await tx.insert(t.processoPassos).values(
          passosModelo.map((m, i) => ({
            processoId: id,
            ordem: i + 1,
            titulo: m.titulo,
            descricao: m.descricao,
            prazo: prazoDoPasso(p.inicio, m.diasAposInicio),
            responsavelId: m.responsavelId ?? p.gestorId,
            pedeAutorizacao: m.pedeAutorizacao,
            emailCliente: m.emailCliente,
            textoEmail: m.textoEmail,
            opcoes: m.opcoes,
            condOrdem: m.condOrdem,
            condOpcao: m.condOpcao,
          })),
        );
      await tx.insert(t.processoEventos).values({
        processoId: id,
        usuarioId: p.usuarioId,
        acao: "criado",
        detalhe: { modelo: modelo?.nome ?? null, recorrente: Boolean(p.recorrenteId) },
      });
      return id;
    });
  } catch (e) {
    if (p.recorrenteId && String((e as Error).message).includes("Duplicate")) return null;
    throw e;
  }
}

/** Inicia os processos recorrentes cuja data chegou. Idempotente (único por recorrência + data). */
export async function gerarRecorrentes(escritorioId: number, hoje: string): Promise<{ criados: number }> {
  const devidos = await db
    .select()
    .from(t.processosRecorrentes)
    .where(and(eq(t.processosRecorrentes.escritorioId, escritorioId), eq(t.processosRecorrentes.ativo, true), lte(t.processosRecorrentes.proximaData, hoje)));
  let criados = 0;
  for (const r of devidos) {
    const { datas, novaProxima } = ocorrenciasVencidas(r.proximaData, r.frequencia as Frequencia, hoje);
    for (const inicio of datas) {
      const id = await iniciarProcesso({
        escritorioId,
        empresaId: r.empresaId,
        modeloId: r.modeloId,
        gestorId: r.gestorId,
        inicio,
        recorrenteId: r.id,
        usuarioId: null,
      });
      if (id) criados++;
    }
    await db.update(t.processosRecorrentes).set({ proximaData: novaProxima }).where(eq(t.processosRecorrentes.id, r.id));
  }
  return { criados };
}
