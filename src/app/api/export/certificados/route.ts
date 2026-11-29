import { celulaCsv } from "@/lib/csv";
import { exigirSessao } from "@/data/sessao";
import { filtrosCert, listarCertificados } from "@/data/certificados";
import { dataCurta, formatarDocumento } from "@/lib/formato";

const celula = celulaCsv;

export async function GET(req: Request) {
  const s = await exigirSessao();
  if (s.perm.empresas < 1) return new Response("Sem acesso", { status: 403 });
  const u = new URL(req.url).searchParams;
  const { linhas } = await listarCertificados(s, filtrosCert(Object.fromEntries(u.entries())));
  const cab = ["Titular", "Documento", "Tipo", "Empresa", "Emissora", "Série", "Válido de", "Válido até", "Dias", "Situação", "Responsável", "Avisar cliente", "Último aviso"];
  const corpo = linhas.map((c) =>
    [c.titular, c.documento ? formatarDocumento(c.documento) : "", c.tipo, c.empresa ?? "", c.emissora ?? "", c.numeroSerie ?? "", dataCurta(c.validoDe), dataCurta(c.validoAte), c.dias, c.situacao, c.responsavel ?? "", c.avisarCliente ? "sim" : "não", dataCurta(c.ultimoAvisoEm)]
      .map(celula)
      .join(";"),
  );
  return new Response("﻿" + [cab.join(";"), ...corpo].join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="certificados.csv"`, "Cache-Control": "private, no-store" },
  });
}
