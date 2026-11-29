import { celulaCsv } from "@/lib/csv";
import { exigirSessao } from "@/data/sessao";
import { filtrosSol, listarSolicitacoes, rotuloStatusSol } from "@/data/solicitacoes";
import { dataCurta } from "@/lib/formato";

const LIMITE = 20000;
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

const celula = celulaCsv;

export async function GET(req: Request) {
  const s = await exigirSessao();
  if (s.perm.solicitacoes < 1) return new Response("Sem acesso", { status: 403 });
  const u = new URL(req.url).searchParams;
  const sp = Object.fromEntries([...u.keys()].map((k) => [k, u.getAll(k)]));
  const { linhas, total } = await listarSolicitacoes(s, { ...filtrosSol(sp), pagina: 1 }, LIMITE);
  const cab = ["Nº", "Assunto", "Empresa", "Tipo", "Status", "Departamento", "Responsável", "Prazo", "Aberta em", "Última atualização", "Avaliação"];
  const corpo = linhas.map((x) =>
    [x.id, x.assunto, x.empresa ?? "", x.origem === "cliente" ? "Com o cliente" : "Interna", rotuloStatusSol[x.status], x.departamento ?? "", x.responsavel ?? "", dataCurta(x.prazo), dataHora.format(x.createdAt), dataHora.format(x.updatedAt), x.avaliacao ?? ""]
      .map(celula)
      .join(";"),
  );
  if (total > LIMITE) corpo.push(celula(`Atenção: exportadas ${LIMITE} de ${total} linhas.`));
  const csv = "﻿" + [cab.join(";"), ...corpo].join("\r\n");
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="solicitacoes.csv"`, "Cache-Control": "private, no-store" },
  });
}
