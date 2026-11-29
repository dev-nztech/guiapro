import { celulaCsv } from "@/lib/csv";
import { exigirSessao } from "@/data/sessao";
import { filtrosRelEmp, relatorioEmpresas } from "@/data/relatorio-empresas";
import { dataCurta, formatarDocumento } from "@/lib/formato";

const celula = celulaCsv;

export async function GET(req: Request) {
  const s = await exigirSessao();
  if (s.perm.empresas < 1) return new Response("Sem acesso", { status: 403 });
  const linhas = await relatorioEmpresas(s, filtrosRelEmp(new URL(req.url).searchParams));
  const cab = ["Código", "CNPJ/CPF", "Razão social", "Apelido", "Cidade", "UF", "Grupo", "Regime", "Situação", "Cliente desde", "Responsáveis", "Contatos", "Obrigações"];
  const corpo = linhas.map((e) => [e.codigo ?? "", formatarDocumento(e.cnpjCpf), e.razaoSocial, e.apelido ?? "", e.cidade ?? "", e.uf ?? "", e.grupo, e.regime ?? "", e.ativa ? "ativa" : "inativa", dataCurta(e.clienteDesde), e.responsaveis ?? "", e.contatos ?? "", Number(e.obrigacoes)].map(celula).join(";"));
  return new Response("﻿" + [cab.join(";"), ...corpo].join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="empresas.csv"`, "Cache-Control": "private, no-store" } });
}
