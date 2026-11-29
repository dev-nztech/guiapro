// Fila de guias "agendado" e "pré-agendado". Rodar periodicamente (npm run enviar-fila).
// Agrupa por empresa + departamento: um e-mail com todas as guias da fila, no horário do departamento.
// Pré-agendadas só saem junto com uma agendada do mesmo grupo.
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { caminhoAbsoluto } from "./arquivos";
import { enviarGuia, smtpConfigurado } from "./email";
import { competencia, dataCurta } from "./formato";
import { montarEmail } from "./modelos-email";
import { enviarAnexoWhatsapp, whatsappAutomatico } from "./whatsapp";
import { comTravaBanco } from "./rotinas";

export const MAX_TENTATIVAS = 5;

/** "HH:MM:SS" de agora em Brasília */
function horaBrasilia(agora: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(agora);
}

type ResultadoFila = { grupos: number; enviados: number; falhas: number; aviso?: string };

/**
 * forcarDepartamentoId: envia já as agendadas desse departamento, sem esperar o horário (botão "Forçar envio").
 * Uma execução por vez (trava no MySQL): o cron e o botão nunca mandam o mesmo anexo duas vezes.
 */
export async function processarFila(agora = new Date(), opcoes: { forcarDepartamentoId?: number; escritorioId?: number } = {}): Promise<ResultadoFila> {
  if (!smtpConfigurado()) return { grupos: 0, enviados: 0, falhas: 0, aviso: "SMTP não configurado; nada enviado." };
  const r = await comTravaBanco("fila-envio", () => processarFilaSemTrava(agora, opcoes));
  return r.rodou ? r.valor : { grupos: 0, enviados: 0, falhas: 0, aviso: "A fila já está sendo enviada neste momento; tente de novo em alguns minutos." };
}

async function processarFilaSemTrava(agora: Date, opcoes: { forcarDepartamentoId?: number; escritorioId?: number }): Promise<ResultadoFila> {
  const hora = horaBrasilia(agora);

  const fila = await db
    .select({
      anexoId: t.demandaAnexos.id,
      envio: t.demandaAnexos.envio,
      tentativas: t.demandaAnexos.envioTentativas,
      caminho: t.demandaAnexos.arquivoPath,
      nome: t.demandaAnexos.nomeOriginal,
      mime: t.demandaAnexos.mime,
      vencimento: t.demandaAnexos.vencimento,
      comentario: t.demandaAnexos.comentarioCliente,
      demandaId: t.demandas.id,
      competencia: t.demandas.competencia,
      empresaId: t.empresas.id,
      escritorioId: t.empresas.escritorioId,
      empresa: t.empresas.razaoSocial,
      unificado: t.empresas.envioUnificado,
      obrigacao: t.obrigacoes.nome,
      competenciaRef: t.obrigacoes.competenciaRef,
      departamentoId: t.departamentos.id,
      departamento: t.departamentos.nome,
      horario: t.departamentos.horarioEnvioAgendado,
      frequencia: t.departamentos.frequenciaEnvio,
    })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .innerJoin(t.departamentos, eq(t.departamentos.id, t.obrigacoes.departamentoId))
    .where(
      and(
        eq(t.demandaAnexos.envioStatus, "na_fila"),
        // "imediato" só aparece aqui quando o envio na hora falhou: a fila tenta de novo
        inArray(t.demandaAnexos.envio, ["agendado", "pre_agendado", "imediato"]),
        lt(t.demandaAnexos.envioTentativas, MAX_TENTATIVAS),
      ),
    );

  const grupos = new Map<string, typeof fila>();
  for (const f of fila) {
    if (opcoes.escritorioId && f.escritorioId !== opcoes.escritorioId) continue;
    // envio unificado: todas as guias da empresa num só e-mail, de qualquer departamento
    const k = f.unificado ? `${f.empresaId}|*` : `${f.empresaId}|${f.departamentoId}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }

  let enviados = 0;
  let falhas = 0;
  let gruposEnviados = 0;
  for (const itens of grupos.values()) {
    const primeiro = itens[0];
    if (!itens.some((i) => i.envio === "agendado" || i.envio === "imediato")) continue; // só pré-agendadas: espera
    const temImediato = itens.some((i) => i.envio === "imediato");
    // "horario": espera o horário do departamento; "hora_em_hora": sai a cada execução da fila
    const forcado = opcoes.forcarDepartamentoId !== undefined && itens.some((i) => i.departamentoId === opcoes.forcarDepartamentoId);
    if (opcoes.forcarDepartamentoId !== undefined && !forcado) continue;
    if (!forcado && !temImediato && primeiro.frequencia === "horario" && hora < itens.reduce((m, i) => (i.horario < m ? i.horario : m), primeiro.horario)) continue;
    const deptosDoGrupo = [...new Set(itens.map((i) => i.departamentoId))];

    const contatos = await db
      .select({ email: t.contatos.email })
      .from(t.contatos)
      .where(
        and(
          eq(t.contatos.empresaId, primeiro.empresaId),
          eq(t.contatos.recebeGuias, true),
          sql`(NOT EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${t.contatos.id})
               OR EXISTS (SELECT 1 FROM contato_departamentos cd WHERE cd.contato_id = ${t.contatos.id} AND cd.departamento_id IN (${sql.join(deptosDoGrupo.map((x) => sql`${x}`), sql`, `)})))`,
        ),
      );
    const para = contatos.map((c) => c.email).filter((e): e is string => Boolean(e));
    const ids = itens.map((i) => i.anexoId);

    try {
      if (!para.length) throw new Error("Empresa sem contato com e-mail para receber guias.");
      const email = await montarEmail(primeiro.escritorioId, "guias_agrupadas", {
        empresa: primeiro.empresa,
        departamento: [...new Set(itens.map((i) => i.departamento))].join(", "),
        lista: itens
          .map((i) => `• ${i.obrigacao} – competência ${competencia(i.competencia, i.competenciaRef)}${i.vencimento ? ` – vence ${dataCurta(i.vencimento)}` : ""}${i.comentario ? `\n  ${i.comentario}` : ""}`)
          .join("\n"),
      });
      await enviarGuia({
        escritorioId: primeiro.escritorioId,
        empresaId: primeiro.empresaId,
        para,
        assunto: email.assunto,
        texto: email.texto,
        anexos: itens.map((i) => ({ nome: i.nome, caminho: caminhoAbsoluto(i.caminho), mime: i.mime })),
        anexoIds: ids,
      });
      await db.update(t.demandaAnexos).set({ envioStatus: "enviado", enviadoEm: new Date() }).where(inArray(t.demandaAnexos.id, ids));
      await db.insert(t.demandaEventos).values(itens.map((i) => ({ demandaId: i.demandaId, usuarioId: null, acao: "anexo_enviado" as const, detalhe: { para, agrupado: itens.length } })));
      enviados += itens.length;
      gruposEnviados++;
      // WhatsApp junto com o e-mail, se o tipo "Envio agendado" estiver ativo em Configurações > Integrações
      if (await whatsappAutomatico(primeiro.escritorioId, "guia_agendada").catch(() => false)) {
        for (const i of itens) await enviarAnexoWhatsapp(primeiro.escritorioId, i.demandaId, i.anexoId, null, { tipo: "guia_agendada" }).catch(() => undefined);
      }
    } catch (e) {
      const msg = String((e as Error).message).slice(0, 500);
      for (const i of itens) {
        const tentativas = i.tentativas + 1;
        await db
          .update(t.demandaAnexos)
          .set({ envioTentativas: tentativas, envioErro: msg, envioStatus: tentativas >= MAX_TENTATIVAS ? "falhou" : "na_fila" })
          .where(eq(t.demandaAnexos.id, i.anexoId));
        if (tentativas >= MAX_TENTATIVAS)
          await db.insert(t.demandaEventos).values({ demandaId: i.demandaId, usuarioId: null, acao: "envio_falhou", detalhe: { erro: msg } });
      }
      falhas += itens.length;
    }
  }
  return { grupos: gruposEnviados, enviados, falhas };
}
