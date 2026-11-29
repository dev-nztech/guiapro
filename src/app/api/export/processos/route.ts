import { celulaCsv } from "@/lib/csv";
import { exigirSessao, hojeIso } from "@/data/sessao";
import { listarProcessos, rotuloStatusProcesso } from "@/data/processos";
import { filtrosProcessos } from "@/lib/filtros-processos";
import { dataCurta } from "@/lib/formato";

const LIMITE = 20000;

const celula = celulaCsv;

export async function GET(req: Request) {
  const s = await exigirSessao();
  if (s.perm.processos < 1) return new Response("Sem acesso", { status: 403 });
  const sp = Object.fromEntries([...new URL(req.url).searchParams.keys()].map((k) => [k, new URL(req.url).searchParams.getAll(k)]));
  const f = { ...filtrosProcessos(sp), pagina: 1 };
  const hoje = hojeIso();
  const { linhas, total } = await listarProcessos(s, f, hoje, LIMITE);
  const cab = ["Processo", "Empresa", "Código", "Status", "Passos concluídos", "Total de passos", "Próximo passo", "Responsável do próximo passo", "Prazo do próximo passo", "Gestor", "Início", "Previsão"];
  const corpo = linhas.map((p) =>
    [
      p.nome,
      p.empresa,
      p.codigoInterno ?? "",
      p.status === "em_andamento" && p.previsao < hoje ? "Atrasado" : rotuloStatusProcesso[p.status],
      p.passosFeitos,
      p.totalPassos,
      p.proximoPasso ?? "",
      p.proximoResp ?? "",
      dataCurta(p.proximoPrazo),
      p.gestor ?? "",
      dataCurta(p.iniciadoEm),
      dataCurta(p.previsao),
    ]
      .map(celula)
      .join(";"),
  );
  if (total > LIMITE) corpo.push(celula(`Atenção: exportadas ${LIMITE} de ${total} linhas. Refine os filtros.`));
  const csv = "﻿" + [cab.join(";"), ...corpo].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="processos-${hoje}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
