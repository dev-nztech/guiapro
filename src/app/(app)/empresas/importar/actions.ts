"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { GRUPO_PADRAO } from "@/data/grupos";
import { mapaRegimeObrigacoes } from "@/data/empresas";
import { listarDepartamentos, listarRegimes } from "@/data/cadastros";
import { decodificarCsv, lerCsv } from "@/lib/csv";
import { acharPorNome, agruparAvisos, lerLinhaEmpresa, mapearCabecalho, normalizarCabecalho } from "@/lib/importar-empresas";

export type Relatorio = { importadas: number; ignoradas: number; contatos: number; departamentosCriados: string[]; gruposCriados: string[]; erros: string[]; msg?: string } | null;

const LIMITE_AVISOS = 300;

/** Nome → id; nomes repetidos (normalizados) ficam ambíguos (null). */
function indicePorNome<T extends { id: number }>(lista: T[], chaves: (x: T) => string[]): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const x of lista)
    for (const k of new Set(chaves(x).map(normalizarCabecalho).filter(Boolean))) m.set(k, m.has(k) && m.get(k) !== x.id ? null : x.id);
  return m;
}

export async function importarEmpresas(_p: Relatorio, form: FormData): Promise<Relatorio> {
  const s = await exigirPermissao((p) => p.empresas >= 2);
  const vazio = { importadas: 0, ignoradas: 0, contatos: 0, departamentosCriados: [], gruposCriados: [], erros: [] };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { ...vazio, msg: "Escolha o arquivo CSV." };
  if (arquivo.size > 5 * 1024 * 1024) return { ...vazio, msg: "Arquivo maior que 5 MB." };

  const linhas = lerCsv(decodificarCsv(new Uint8Array(await arquivo.arrayBuffer())));
  if (linhas.length < 2) return { ...vazio, msg: "A planilha está vazia." };
  const { ix, extras } = mapearCabecalho(linhas[0]);
  if (ix.cnpj < 0 || ix.razao < 0) return { ...vazio, msg: 'A planilha precisa das colunas "CNPJ" e "Razão social". Use a planilha modelo.' };

  const [regimes, mapa, departamentos, usuarios, existentes, gruposExistentes] = await Promise.all([
    listarRegimes(s),
    mapaRegimeObrigacoes(s),
    listarDepartamentos(s),
    db.select({ id: t.usuarios.id, nome: t.usuarios.nome, email: t.usuarios.email }).from(t.usuarios).where(and(eq(t.usuarios.escritorioId, s.escritorioId), eq(t.usuarios.ativo, true))),
    db.select({ doc: t.empresas.cnpjCpf, codigo: t.empresas.codigoInterno }).from(t.empresas).where(eq(t.empresas.escritorioId, s.escritorioId)),
    db.select({ nome: t.empresaGrupos.nome }).from(t.empresaGrupos).where(eq(t.empresaGrupos.escritorioId, s.escritorioId)),
  ]);
  const deptoPorNome = indicePorNome(departamentos, (d) => [d.nome]);
  const usuarioPorNome = indicePorNome(usuarios, (u) => [u.nome, u.email]);
  const docs = new Set(existentes.map((e) => e.doc));
  const codigos = new Set(existentes.map((e) => e.codigo).filter(Boolean));

  const avisos: { linha: number | null; texto: string }[] = [];
  const aviso = (linha: number | null, texto: string) => avisos.push({ linha, texto });

  // colunas a mais: departamento (responsável pela empresa). As que vêm depois de "Tags" e não existem são criadas.
  const podeCriarDepto = s.perm.departamentos >= 2;
  const departamentosCriados: string[] = [];

  // grupo de empresas: precisa estar cadastrado em Grupos; o que não existe é criado (mesmo nome, sem acento/maiúscula)
  const gruposCriados: string[] = [];
  const gruposPorNome = new Map(gruposExistentes.map((g) => [normalizarCabecalho(g.nome), g.nome]));
  const resolverGrupo = async (nome: string): Promise<string> => {
    const k = normalizarCabecalho(nome);
    if (!k || nome.toLowerCase() === GRUPO_PADRAO.toLowerCase()) return GRUPO_PADRAO;
    const ja = gruposPorNome.get(k);
    if (ja) return ja;
    await db.insert(t.empresaGrupos).values({ escritorioId: s.escritorioId, nome }).onDuplicateKeyUpdate({ set: { nome: sql`nome` } });
    gruposPorNome.set(k, nome);
    gruposCriados.push(nome);
    return nome;
  };
  const criarDepto = async (nomeOriginal: string) => {
    const nome = nomeOriginal.trim().slice(0, 80);
    const [res] = await db.insert(t.departamentos).values({ escritorioId: s.escritorioId, nome });
    const novoId = (res as unknown as { insertId: number }).insertId;
    deptoPorNome.set(normalizarCabecalho(nome), novoId);
    departamentosCriados.push(nome);
    return novoId;
  };
  const colunasResp: { i: number; nome: string; departamentoId: number }[] = [];
  for (const c of extras) {
    const id = deptoPorNome.get(normalizarCabecalho(c.nome));
    if (id) colunasResp.push({ ...c, departamentoId: id });
    else if (id === null) aviso(null, `Coluna "${c.nome}": há mais de um departamento com esse nome; coluna ignorada`);
    else if (!c.depoisDeTags) aviso(null, `Coluna "${c.nome}" ignorada: não é um campo do cadastro (departamentos vão depois da coluna "Tags")`);
    else if (!linhas.slice(1).some((l) => (l[c.i] ?? "").trim())) continue; // coluna vazia: nada a importar, não cria
    else if (!podeCriarDepto) aviso(null, `Departamento "${c.nome}" não existe e seu usuário não pode criar departamentos: coluna ignorada`);
    else colunasResp.push({ ...c, departamentoId: await criarDepto(c.nome) });
  }
  const verHonorarios = s.perm.verHonorarios;

  let importadas = 0;
  let ignoradas = 0;
  let contatos = 0;
  /** empresas criadas nesta importação: outra linha com o mesmo CNPJ acrescenta um contato */
  const criadas = new Map<string, number>();
  /** responsáveis da planilha que não são usuários do GuiaPro, por pessoa */
  const semUsuario = new Map<string, { nome: string; deptos: Set<string>; linhas: Set<number> }>();

  for (let n = 1; n < linhas.length; n++) {
    const l = linhas[n];
    const linhaNum = n + 1;
    const r = lerLinhaEmpresa(l, ix);
    if (!r.ok) {
      aviso(linhaNum, `${r.erro}: não importada`);
      continue;
    }
    const { empresa: e } = r;
    const avisosLinha = [...r.avisos];

    // departamentos do contato: os que não existem são criados (mesma regra das colunas de departamento)
    const deptosContato: number[] = [];
    for (const nome of e.contato?.departamentos ?? []) {
      const id = deptoPorNome.get(normalizarCabecalho(nome));
      if (id) deptosContato.push(id);
      else if (id === null) avisosLinha.push(`departamento do contato "${nome}" ambíguo: há mais de um com esse nome`);
      else if (!podeCriarDepto) avisosLinha.push(`departamento do contato "${nome}" não existe e seu usuário não pode criar departamentos`);
      else deptosContato.push(await criarDepto(nome));
    }

    // CNPJ repetido na planilha: a empresa acabou de ser criada; só acrescenta o contato da linha
    const criadaAgora = criadas.get(e.cnpjCpf);
    if (criadaAgora) {
      if (e.contato) {
        await gravarContato(criadaAgora, e.contato, deptosContato, s.userId);
        contatos++;
      } else ignoradas++;
      avisosLinha.forEach((a) => aviso(linhaNum, a));
      continue;
    }
    if (docs.has(e.cnpjCpf)) {
      ignoradas++;
      continue;
    }

    let codigoInterno = e.codigoInterno;
    if (codigoInterno && codigos.has(codigoInterno)) {
      avisosLinha.push(`ID ${codigoInterno} já é usado por outra empresa: importada sem código`);
      codigoInterno = null;
    }
    let regimeId: number | undefined;
    if (e.regime) {
      const reg = acharPorNome(e.regime, regimes);
      if (reg) {
        regimeId = reg.id;
        if (normalizarCabecalho(reg.nome) !== normalizarCabecalho(e.regime)) aviso(null, `Regime "${e.regime}" importado como "${reg.nome}"`);
      } else avisosLinha.push(`regime "${e.regime}" ${reg === null ? "ambíguo" : "não encontrado"}: importada sem regime`);
    }
    if (e.honorarioCentavos != null && !verHonorarios) aviso(null, "Honorários não importados: seu usuário não tem permissão para ver honorários");

    const responsaveis = colunasResp.flatMap((c) => {
      const txt = (l[c.i] ?? "").trim();
      if (!txt) return [];
      const usuarioId = usuarioPorNome.get(normalizarCabecalho(txt));
      if (usuarioId === null) {
        avisosLinha.push(`responsável "${txt}" (${c.nome}) ambíguo: há mais de um usuário com esse nome`);
        return [];
      }
      if (!usuarioId) {
        // agrupado por pessoa no fim (um aviso com todos os departamentos e linhas)
        const k = normalizarCabecalho(txt);
        const f = semUsuario.get(k) ?? { nome: txt, deptos: new Set<string>(), linhas: new Set<number>() };
        f.deptos.add(c.nome);
        f.linhas.add(linhaNum);
        semUsuario.set(k, f);
        return [];
      }
      return [{ departamentoId: c.departamentoId, usuarioId }];
    });

    const { regime: _r, tags, contato, codigoInterno: _c, honorarioCentavos, ...campos } = e;
    campos.grupo = await resolverGrupo(campos.grupo);
    const empresaId = await db.transaction(async (tx) => {
      const [res] = await tx.insert(t.empresas).values({
        ...campos,
        escritorioId: s.escritorioId,
        codigoInterno,
        regimeId: regimeId ?? null,
        honorarioCentavos: verHonorarios ? honorarioCentavos : null,
      });
      const empresaId = (res as unknown as { insertId: number }).insertId;
      const obrigs = regimeId ? mapa[regimeId] ?? [] : [];
      if (obrigs.length) await tx.insert(t.empresaObrigacoes).values(obrigs.map((o) => ({ empresaId, obrigacaoId: o })));
      if (responsaveis.length) await tx.insert(t.empresaResponsaveis).values(responsaveis.map((x) => ({ empresaId, ...x })));
      if (tags.length) {
        await tx.insert(t.tags).values(tags.map((nome) => ({ escritorioId: s.escritorioId, nome }))).onDuplicateKeyUpdate({ set: { nome: sql`nome` } });
        const tagIds = await tx.select({ id: t.tags.id }).from(t.tags).where(and(eq(t.tags.escritorioId, s.escritorioId), inArray(t.tags.nome, tags)));
        if (tagIds.length) await tx.insert(t.empresaTags).values(tagIds.map((x) => ({ empresaId, tagId: x.id })));
      }
      await tx.insert(t.empresaEventos).values({ empresaId, usuarioId: s.userId, acao: "criada", detalhe: { via: "importação" } });
      return empresaId;
    });
    if (contato) {
      await gravarContato(empresaId, contato, deptosContato, s.userId);
      contatos++;
    }
    docs.add(e.cnpjCpf);
    criadas.set(e.cnpjCpf, empresaId);
    if (codigoInterno) codigos.add(codigoInterno);
    importadas++;
    avisosLinha.forEach((a) => aviso(linhaNum, a));
  }

  for (const f of semUsuario.values()) {
    const deptos = [...f.deptos].join(", ");
    const texto = `"${f.nome}" não é usuário ativo do GuiaPro: não ficou como responsável (${deptos}). Cadastre o usuário e marque-o nas empresas`;
    for (const linha of f.linhas) aviso(linha, texto);
  }

  revalidatePath("/empresas");
  const erros = agruparAvisos(avisos);
  const resto = erros.length - LIMITE_AVISOS;
  return {
    importadas,
    ignoradas,
    contatos,
    departamentosCriados,
    gruposCriados,
    erros: resto > 0 ? [...erros.slice(0, LIMITE_AVISOS), `… e mais ${resto} aviso(s)`] : erros,
  };
}

async function gravarContato(
  empresaId: number,
  c: { nome: string; cargo: string | null; telefone: string | null; email: string | null },
  departamentoIds: number[],
  usuarioId: number,
) {
  await db.transaction(async (tx) => {
    const [res] = await tx.insert(t.contatos).values({ empresaId, nome: c.nome, cargo: c.cargo, telefone: c.telefone, email: c.email, recebeGuias: Boolean(c.email) });
    const contatoId = (res as unknown as { insertId: number }).insertId;
    if (departamentoIds.length) await tx.insert(t.contatoDepartamentos).values([...new Set(departamentoIds)].map((departamentoId) => ({ contatoId, departamentoId })));
    await tx.insert(t.empresaEventos).values({ empresaId, usuarioId, acao: "contato_incluido", detalhe: { nome: c.nome } });
  });
}
