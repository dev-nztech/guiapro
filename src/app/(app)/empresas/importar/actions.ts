"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { mapaRegimeObrigacoes } from "@/data/empresas";
import { listarRegimes } from "@/data/cadastros";
import { lerCsv } from "@/lib/csv";
import { limparDocumento } from "@/lib/formato";

export type Relatorio = { importadas: number; ignoradas: number; erros: string[]; msg?: string } | null;

const norm = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "_");

export async function importarEmpresas(_p: Relatorio, form: FormData): Promise<Relatorio> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { importadas: 0, ignoradas: 0, erros: [], msg: "Escolha o arquivo CSV." };
  if (arquivo.size > 5 * 1024 * 1024) return { importadas: 0, ignoradas: 0, erros: [], msg: "Arquivo maior que 5 MB." };

  const linhas = lerCsv(await arquivo.text());
  if (linhas.length < 2) return { importadas: 0, ignoradas: 0, erros: [], msg: "A planilha está vazia." };
  const cab = linhas[0].map(norm);
  const col = (...nomes: string[]) => cab.findIndex((c) => nomes.includes(c));
  const ix = {
    cnpj: col("cnpj", "cnpj_cpf", "cpf", "documento"),
    razao: col("razao_social", "razao"),
    fantasia: col("nome_fantasia", "fantasia"),
    codigo: col("codigo", "codigo_interno", "id"),
    cidade: col("cidade", "municipio"),
    uf: col("uf", "estado"),
    ibge: col("ibge", "codigo_ibge", "municipio_ibge"),
    regime: col("regime", "regime_tributario"),
    grupo: col("grupo"),
  };
  if (ix.cnpj < 0 || ix.razao < 0) return { importadas: 0, ignoradas: 0, erros: [], msg: "A planilha precisa das colunas cnpj e razao_social." };

  const [regimes, mapa, existentes] = await Promise.all([
    listarRegimes(s),
    mapaRegimeObrigacoes(s),
    db.select({ doc: t.empresas.cnpjCpf, codigo: t.empresas.codigoInterno }).from(t.empresas).where(eq(t.empresas.escritorioId, s.escritorioId)),
  ]);
  const regimePorNome = new Map(regimes.map((r) => [norm(r.nome), r.id]));
  const docs = new Set(existentes.map((e) => e.doc));
  const codigos = new Set(existentes.map((e) => e.codigo).filter(Boolean));

  let importadas = 0;
  let ignoradas = 0;
  const erros: string[] = [];
  const v = (l: string[], i: number) => (i >= 0 ? (l[i] ?? "").trim() : "");

  for (let n = 1; n < linhas.length; n++) {
    const l = linhas[n];
    const linhaNum = n + 1;
    const doc = limparDocumento(v(l, ix.cnpj));
    const razao = v(l, ix.razao);
    if (doc.length !== 14 && doc.length !== 11) { erros.push(`Linha ${linhaNum}: documento inválido`); continue; }
    if (razao.length < 2) { erros.push(`Linha ${linhaNum}: razão social vazia`); continue; }
    if (docs.has(doc)) { ignoradas++; continue; }

    const codigoTxt = v(l, ix.codigo);
    const codigo = /^\d+$/.test(codigoTxt) ? Number(codigoTxt) : null;
    if (codigo && codigos.has(codigo)) { erros.push(`Linha ${linhaNum}: código ${codigo} já usado`); continue; }
    const uf = v(l, ix.uf).toUpperCase();
    const ibge = v(l, ix.ibge).replace(/\D/g, "");
    const regimeTxt = v(l, ix.regime);
    const regimeId = regimeTxt ? regimePorNome.get(norm(regimeTxt)) : undefined;
    if (regimeTxt && !regimeId) erros.push(`Linha ${linhaNum}: regime "${regimeTxt}" não encontrado — importada sem regime`);

    await db.transaction(async (tx) => {
      const [res] = await tx.insert(t.empresas).values({
        escritorioId: s.escritorioId,
        cnpjCpf: doc,
        razaoSocial: razao.slice(0, 200),
        nomeFantasia: (v(l, ix.fantasia) || razao).slice(0, 200),
        codigoInterno: codigo,
        cidade: v(l, ix.cidade).slice(0, 100) || null,
        uf: /^[A-Z]{2}$/.test(uf) ? uf : null,
        municipioIbge: /^\d{7}$/.test(ibge) ? ibge : null,
        regimeId: regimeId ?? null,
        grupo: v(l, ix.grupo).slice(0, 80) || "Geral",
      });
      const empresaId = (res as unknown as { insertId: number }).insertId;
      const obrigs = regimeId ? mapa[regimeId] ?? [] : [];
      if (obrigs.length) await tx.insert(t.empresaObrigacoes).values(obrigs.map((o) => ({ empresaId, obrigacaoId: o })));
    });
    docs.add(doc);
    if (codigo) codigos.add(codigo);
    importadas++;
  }

  revalidatePath("/empresas");
  return { importadas, ignoradas, erros: erros.slice(0, 100) };
}
