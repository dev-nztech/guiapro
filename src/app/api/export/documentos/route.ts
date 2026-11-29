import { celulaCsv } from "@/lib/csv";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { filtrosDocs, listarCobrancas, rotuloStatusCob } from "@/data/documentos";
import { rotuloComp } from "@/lib/docs-servico";
import { dataCurta } from "@/lib/formato";

const LIMITE = 20000;
const celula = celulaCsv;

export async function GET(req: Request) {
  const s = await exigirSessao();
  if (s.perm.documentos < 1) return new Response("Sem acesso", { status: 403 });
  const u = new URL(req.url).searchParams;
  const sp = Object.fromEntries([...u.keys()].map((k) => [k, u.getAll(k)]));
  const hoje = hojeIso();
  const { linhas, total } = await listarCobrancas(s, { ...filtrosDocs(sp), pagina: 1 }, hoje, LIMITE);
  const cab = ["Empresa", "Documento", "Matriz", "Competência", "Até", "Situação", "Motivo", "Recebido em", "Analisado por", "Arquivos"];
  const corpo = linhas.map((d) =>
    [
      d.empresa,
      d.nome,
      d.matriz ?? "",
      rotuloComp(d.competencia),
      dataCurta(d.vencimento),
      (d.status === "pendente" || d.status === "recusado") && d.vencimento < hoje ? "Vencido" : rotuloStatusCob[d.status],
      d.motivo ?? "",
      d.recebidoEm ? d.recebidoEm.toISOString().slice(0, 10).split("-").reverse().join("/") : "",
      d.analisadoPor ?? "",
      d.arquivos.length,
    ]
      .map(celula)
      .join(";"),
  );
  if (total > LIMITE) corpo.push(celula(`Atenção: exportadas ${LIMITE} de ${total} linhas.`));
  const csv = "﻿" + [cab.join(";"), ...corpo].join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="documentos-${hoje}.csv"`, "Cache-Control": "private, no-store" } });
}
