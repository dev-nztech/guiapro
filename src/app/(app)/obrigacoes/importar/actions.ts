"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos } from "@/data/cadastros";
import { ErroPlanilha, lerPlanilha, tipoPlanilha } from "@/lib/planilha";
import { acharPorNome, agruparAvisos, normalizarCabecalho } from "@/lib/importar-empresas";
import { lerLinhaObrigacao, mapearCabecalhoObrigacoes, partesDepartamento } from "@/lib/importar-obrigacoes";

export type RelatorioObrigacoes = { importadas: number; ignoradas: number; departamentosCriados: string[]; erros: string[]; msg?: string } | null;

const LIMITE_AVISOS = 300;

export async function importarObrigacoes(_p: RelatorioObrigacoes, form: FormData): Promise<RelatorioObrigacoes> {
  const s = await exigirPermissao((p) => p.obrigacoes >= 4);
  const vazio = { importadas: 0, ignoradas: 0, departamentosCriados: [], erros: [] };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { ...vazio, msg: "Escolha a planilha (.xlsx ou .xls)." };
  if (arquivo.size > 10 * 1024 * 1024) return { ...vazio, msg: "Planilha maior que 10 MB." };

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!tipoPlanilha(bytes)) return { ...vazio, msg: "Envie a planilha do Excel (.xlsx ou .xls). CSV não é aceito." };
  let linhas: string[][];
  try {
    linhas = lerPlanilha(bytes);
  } catch (e) {
    if (e instanceof ErroPlanilha) return { ...vazio, msg: e.message };
    return { ...vazio, msg: "Não foi possível ler a planilha. Abra no Excel e salve de novo como .xlsx." };
  }
  if (linhas.length < 2) return { ...vazio, msg: "A planilha está vazia." };
  const { ix, meses } = mapearCabecalhoObrigacoes(linhas[0]);
  if (ix.nome < 0 || ix.departamento < 0)
    return { ...vazio, msg: 'A planilha precisa das colunas "Nome da Obrigação" e "Departamento e Responsável". Use a planilha modelo.' };

  const [departamentos, usuarios, existentes] = await Promise.all([
    listarDepartamentos(s),
    db.select({ nome: t.usuarios.nome, email: t.usuarios.email }).from(t.usuarios).where(and(eq(t.usuarios.escritorioId, s.escritorioId), eq(t.usuarios.ativo, true))),
    db.select({ nome: t.obrigacoes.nome }).from(t.obrigacoes).where(eq(t.obrigacoes.escritorioId, s.escritorioId)),
  ]);
  const deptos = departamentos.map((d) => ({ id: d.id, nome: d.nome }));
  const ehUsuario = new Set(usuarios.flatMap((u) => [u.nome, u.email]).map(normalizarCabecalho).filter(Boolean));
  const nomes = new Set(existentes.map((o) => normalizarCabecalho(o.nome)));

  const avisos: { linha: number | null; texto: string }[] = [];
  const aviso = (linha: number | null, texto: string) => avisos.push({ linha, texto });
  const podeCriarDepto = s.perm.departamentos >= 2;
  const departamentosCriados: string[] = [];

  /**
   * "Departamento e Responsável": o texto inteiro é o departamento; se não for, a parte antes de " - " / "(" quando
   * ela já existe ou o resto é um usuário ("Fiscal - Fulano"). Departamento que não existe é criado.
   */
  async function resolverDepto(txt: string): Promise<{ id: number } | { erro: string }> {
    const inteiro = acharPorNome(txt, deptos);
    if (inteiro) return { id: inteiro.id };
    if (inteiro === null) return { erro: `departamento "${txt}" ambíguo: há mais de um com esse nome` };
    const { completo, departamento } = partesDepartamento(txt);
    let nome = completo;
    if (departamento !== completo) {
      const parte = acharPorNome(departamento, deptos);
      if (parte) return { id: parte.id };
      const resto = completo.slice(departamento.length).replace(/^[\s\-–—/(]+|[\s)]+$/g, "");
      if (ehUsuario.has(normalizarCabecalho(resto))) nome = departamento;
    }
    nome = nome.slice(0, 80);
    if (!podeCriarDepto) return { erro: `departamento "${nome}" não existe e seu usuário não pode criar departamentos` };
    const [res] = await db.insert(t.departamentos).values({ escritorioId: s.escritorioId, nome });
    const id = (res as unknown as { insertId: number }).insertId;
    deptos.push({ id, nome });
    departamentosCriados.push(nome);
    return { id };
  }

  let importadas = 0;
  let ignoradas = 0;
  for (let n = 1; n < linhas.length; n++) {
    const linhaNum = n + 1;
    const r = lerLinhaObrigacao(linhas[n], ix, meses);
    if (r.ok === "pular") continue;
    if (!r.ok) {
      aviso(linhaNum, `${r.erro}: não importada`);
      continue;
    }
    const { obrigacao: o } = r;
    const chave = normalizarCabecalho(o.nome);
    if (nomes.has(chave)) {
      ignoradas++;
      continue;
    }
    const dep = await resolverDepto(o.departamento);
    if ("erro" in dep) {
      aviso(linhaNum, `${dep.erro}: "${o.nome}" não importada`);
      continue;
    }
    const { departamento: _d, prazos, ...dados } = o;
    try {
      await db.transaction(async (tx) => {
        const [res] = await tx.insert(t.obrigacoes).values({ ...dados, departamentoId: dep.id, escritorioId: s.escritorioId });
        const obrigacaoId = (res as unknown as { insertId: number }).insertId;
        await tx.insert(t.obrigacaoPrazos).values(prazos.map((p, i) => ({ obrigacaoId, mes: i + 1, tipo: p.tipo, dia: p.dia })));
      });
    } catch (e) {
      if (String((e as Error).message).includes("Duplicate")) {
        nomes.add(chave);
        ignoradas++;
        continue;
      }
      throw e;
    }
    nomes.add(chave);
    importadas++;
    r.avisos.forEach((a) => aviso(linhaNum, a));
  }

  revalidatePath("/obrigacoes");
  const erros = agruparAvisos(avisos);
  const resto = erros.length - LIMITE_AVISOS;
  return {
    importadas,
    ignoradas,
    departamentosCriados,
    erros: resto > 0 ? [...erros.slice(0, LIMITE_AVISOS), `… e mais ${resto} aviso(s)`] : erros,
  };
}
