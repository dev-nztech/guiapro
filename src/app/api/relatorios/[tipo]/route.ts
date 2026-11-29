import { celulaCsv } from "@/lib/csv";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { emailsContatos, filtrosRel, insights, performanceAnalistas, performanceDepartamentos, responsaveisPorDepartamento } from "@/data/relatorios";
import { horas, pct } from "@/lib/apla";


const celula = celulaCsv;
const csv = (nome: string, cab: string[], linhas: unknown[][]) =>
  new Response("﻿" + [cab, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}.csv"`, "Cache-Control": "private, no-store" },
  });

const CAB = ["Total", "No prazo", "Com atraso", "Vencidas", "A vencer", "Dispensadas", "Pontualidade", "Tempo entregue"];
type M = { total: number; noPrazo: number; comAtraso: number; vencidas: number; abertas: number; dispensadas: number; pontualidade: number | null; tempoMin: number };
const met = (m: M) => [m.total, m.noPrazo, m.comAtraso, m.vencidas, m.abertas, m.dispensadas, pct(m.pontualidade), horas(m.tempoMin)];

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const s = await exigirSessao();
  if (!s.perm.relatorios) return new Response("Sem acesso", { status: 403 });
  const { tipo } = await params;
  const u = new URL(req.url).searchParams;
  const hoje = hojeIso();
  const f = filtrosRel(Object.fromEntries(u.entries()), hoje);
  if (tipo === "insights") {
    const r = await insights(s, f, hoje);
    return csv(`insights-${f.de}-a-${f.ate}`, ["Obrigação", ...CAB], r.porObrigacao.map((o) => [o.nome, ...met(o)]));
  }
  if (tipo === "analistas") {
    const r = await performanceAnalistas(s, f, hoje);
    return csv(`analistas-${f.de}-a-${f.ate}`, ["Responsável", ...CAB, "Passos de processos", "Solicitações finalizadas", "Avaliação média"], r.map((l) => [l.nome ?? "Sem responsável", ...met(l), l.passos, l.solicitacoes, l.avaliacao?.toFixed(1) ?? ""]));
  }
  if (tipo === "departamentos") {
    const r = await performanceDepartamentos(s, f, hoje);
    return csv(`departamentos-${f.de}-a-${f.ate}`, ["Departamento", ...CAB], r.map((l) => [l.nome, ...met(l)]));
  }
  if (tipo === "responsaveis") {
    const { deptos, linhas } = await responsaveisPorDepartamento(s);
    return csv("responsaveis-por-departamento", ["Empresa", "Código", ...deptos.map((d) => d.nome)], linhas.map((e) => [e.nome, e.codigo ?? "", ...e.responsaveis.map((r) => r.nome ?? (r.padrao ? `${r.padrao} (padrão)` : ""))]));
  }
  if (tipo === "emails") {
    const r = await emailsContatos(s);
    return csv("contatos", ["Empresa", "Código", "Nome", "Cargo", "E-mail", "Telefone", "Recebe guias", "Portal"], r.map((c) => [c.empresa, c.codigo ?? "", c.nome, c.cargo ?? "", c.email ?? "", c.telefone ?? "", c.recebeGuias ? "Sim" : "Não", c.portal ? "Sim" : "Não"]));
  }
  return new Response("Relatório desconhecido", { status: 404 });
}
