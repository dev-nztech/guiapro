import { celulaCsv } from "@/lib/csv";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { listarDemandas } from "@/data/demandas";
import { filtrosDeParams } from "@/lib/filtros-entregas";
import { estaAtrasada } from "@/lib/prazos";
import { competencia, dataCurta, formatarDocumento } from "@/lib/formato";

const LIMITE = 20000;

const celula = celulaCsv;

export async function GET(req: Request) {
  const s = await exigirSessao();
  const filtros = filtrosDeParams(new URL(req.url).searchParams);
  const { linhas, total } = await listarDemandas(s, { ...filtros, limite: LIMITE });
  const hoje = hojeIso();

  const cab = ["Obrigação", "Empresa", "Código", "CNPJ/CPF", "Competência", "Prazo técnico", "Prazo legal", "Status", "Departamento", "Responsável", "Protocolo"];
  const corpo = linhas.map((d) =>
    [
      d.obrigacao,
      d.empresa,
      d.codigoInterno ?? "",
      formatarDocumento(d.cnpjCpf),
      competencia(d.competencia, d.competenciaRef),
      dataCurta(d.prazoTecnico),
      dataCurta(d.prazoLegal),
      estaAtrasada(d.status, d.prazoLegal, hoje) ? "atrasada" : d.status,
      d.departamento,
      d.responsavel ?? "",
      d.protocolo ?? "",
    ]
      .map(celula)
      .join(";"),
  );
  if (total > LIMITE) corpo.push(celula(`Atenção: exportadas ${LIMITE} de ${total} linhas. Refine os filtros.`));

  // BOM + ";" → o Excel em português abre direto, com acentos
  const csv = "﻿" + [cab.join(";"), ...corpo].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="entregas-${hoje}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
