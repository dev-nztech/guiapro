// Lembrete ao cliente: N dias antes do vencimento das guias já enviadas, um e-mail por empresa com a lista.
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { db, t } from "@/db";
import { addDias } from "./prazos";
import { enviarGuia, smtpConfigurado } from "./email";
import { competencia, dataCurta } from "./formato";
import { enviarWhatsappEmpresa, whatsappAutomatico } from "./whatsapp";

export async function enviarLembretesVencimento(escritorioId: number, hoje: string): Promise<{ empresas: number; guias: number; aviso?: string }> {
  const [cfg] = await db.select({ dias: t.configuracoes.lembreteVencDias }).from(t.configuracoes).where(eq(t.configuracoes.escritorioId, escritorioId)).limit(1);
  const dias = cfg?.dias ?? 0;
  if (!dias) return { empresas: 0, guias: 0, aviso: "Lembrete de vencimento desligado em Configurações." };
  const porEmail = smtpConfigurado();
  const porWhatsapp = await whatsappAutomatico(escritorioId, "lembrete_vencimento").catch(() => false);
  if (!porEmail && !porWhatsapp) return { empresas: 0, guias: 0, aviso: "Nem e-mail nem WhatsApp (lembrete) configurados." };
  const ate = addDias(hoje, dias);
  const itens = await db
    .select({ anexoId: t.demandaAnexos.id, demandaId: t.demandas.id, vencimento: t.demandaAnexos.vencimento, nome: t.demandaAnexos.nomeOriginal, empresaId: t.empresas.id, empresa: t.empresas.razaoSocial, obrigacao: t.obrigacoes.nome, competencia: t.demandas.competencia, competenciaRef: t.obrigacoes.competenciaRef })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(and(eq(t.demandas.escritorioId, escritorioId), eq(t.demandaAnexos.envioStatus, "enviado"), isNull(t.demandaAnexos.lembreteEnviadoEm), gte(t.demandaAnexos.vencimento, hoje), lte(t.demandaAnexos.vencimento, ate), eq(t.empresas.bloquearEnvio, false)));
  const porEmpresa = new Map<number, typeof itens>();
  for (const i of itens) porEmpresa.set(i.empresaId, [...(porEmpresa.get(i.empresaId) ?? []), i]);
  let empresas = 0, guias = 0;
  for (const [empresaId, lista] of porEmpresa) {
    const contatos = porEmail ? await db.select({ email: t.contatos.email }).from(t.contatos).where(and(eq(t.contatos.empresaId, empresaId), eq(t.contatos.recebeGuias, true))) : [];
    const para = contatos.map((c) => c.email).filter((e): e is string => Boolean(e));
    const ordenada = lista.sort((a, b) => a.vencimento!.localeCompare(b.vencimento!));
    const linhas = ordenada.map((i) => `• ${i.obrigacao} – ${competencia(i.competencia, i.competenciaRef)} – vence ${dataCurta(i.vencimento)}`);
    let foi = false;
    if (para.length) {
      try {
        await enviarGuia({
          escritorioId,
          empresaId,
          para,
          assunto: `Lembrete: guias a vencer – ${lista[0].empresa}`,
          texto: `Olá,\n\nLembramos que as guias abaixo, já enviadas, vencem nos próximos dias:\n\n${linhas.join("\n")}\n\nSe já pagou, desconsidere este aviso.`,
          anexos: [],
          anexoIds: lista.map((i) => i.anexoId),
        });
        foi = true;
      } catch {
        // segue; tenta de novo na próxima execução se nada foi
      }
    }
    if (porWhatsapp) {
      const r = await enviarWhatsappEmpresa({
        escritorioId,
        empresaId,
        tipo: "lembrete_vencimento",
        valores: {
          empresa: lista[0].empresa,
          guias: ordenada.map((i) => `${i.obrigacao} ${competencia(i.competencia, i.competenciaRef)} vence ${dataCurta(i.vencimento)}`).join("; "),
          vencimento: dataCurta(ordenada[0].vencimento),
        },
      }).catch(() => ({ enviados: 0 }));
      if (r.enviados) foi = true;
    }
    if (!foi) continue;
    await db.update(t.demandaAnexos).set({ lembreteEnviadoEm: new Date() }).where(inArray(t.demandaAnexos.id, lista.map((i) => i.anexoId)));
    await db.insert(t.demandaEventos).values(lista.map((i) => ({ demandaId: i.demandaId, usuarioId: null, acao: "lembrete_vencimento" as const, detalhe: { para, vencimento: i.vencimento } })));
    empresas++;
    guias += lista.length;
  }
  return { empresas, guias };
}
