"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { lerTextoPdf } from "@/lib/leitor-servico";
import { documentosNoTexto, normalizarCodigo } from "@/lib/robo-cliente";
import { identificarClienteDoc, regraCliente, templatesAtivos } from "@/lib/robo-documentos";
import { aprenderComTextos, avaliarRegras, avaliarTemplates, datasDoDocumento, escolherTemplate, limparRegras, montarCaminho, prepararTexto } from "@/lib/robo-templates";

export type Estado = { ok?: boolean; msg?: string } | null;

async function exigirAdmin() {
  const s = await exigirSessao();
  if (!s.perm.configuracoes) throw new Error("Sem permissão.");
  return s;
}

const linhas = (v: FormDataEntryValue | null) => String(v ?? "").split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
const MAX_PDF = 15 * 1024 * 1024;

/** Configuração do escritório para um template (obrigações, cópia local, e-mail, reenvio, identificação do cliente...). */
export async function salvarConfigTemplate(_: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirAdmin();
  const templateId = Number(fd.get("templateId"));
  const [tpl] = await db.select({ id: t.roboTemplates.id }).from(t.roboTemplates).where(and(eq(t.roboTemplates.id, templateId), or(isNull(t.roboTemplates.escritorioId), eq(t.roboTemplates.escritorioId, s.escritorioId))));
  if (!tpl) return { msg: "Template não encontrado." };
  const obrigs = fd.getAll("obrigacoes").map(Number).filter((n) => n > 0);
  const validas = obrigs.length ? (await db.select({ id: t.obrigacoes.id }).from(t.obrigacoes).where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), inArray(t.obrigacoes.id, obrigs)))).map((x) => x.id) : [];
  const aoReenviar = String(fd.get("aoReenviar"));
  const modo = String(fd.get("clienteModo"));
  const clienteModo: "automatico" | "rotulo" | "codigo" = modo === "rotulo" || modo === "codigo" ? modo : "automatico";
  const clienteRotulo = String(fd.get("clienteRotulo") ?? "").trim().slice(0, 120) || null;
  if (clienteModo !== "automatico" && !clienteRotulo) return { msg: "Informe o rótulo que vem antes do CNPJ/CPF ou do código do cliente." };
  const ignorar = String(fd.get("ignorarDocs") ?? "").split(/[\s,;]+/).map((x) => x.replace(/\D/g, "")).filter(Boolean);
  const invalidos = ignorar.filter((x) => x.length !== 11 && x.length !== 14);
  if (invalidos.length) return { msg: `"Nunca é o cliente": ${invalidos.join(", ")} não é CNPJ (14 dígitos) nem CPF (11 dígitos).` };
  const dados = {
    copiaLocal: fd.get("copiaLocal") === "sim",
    enviaEmail: fd.get("enviaEmail") === "sim",
    mininome: String(fd.get("mininome") ?? "").trim().slice(0, 60) || null,
    caminhoLocal: String(fd.get("caminhoLocal") ?? "").trim().slice(0, 255) || null,
    aoReenviar: (t.aoReenviar as readonly string[]).includes(aoReenviar) ? (aoReenviar as (typeof t.aoReenviar)[number]) : "ignora",
    semDemanda: fd.get("semDemanda") === "cria" ? ("cria" as const) : ("ignora" as const),
    anteciparVencimento: fd.get("antecipar") === "sim",
    mensagemAntecipado: String(fd.get("mensagemAntecipado") ?? "").trim().slice(0, 255) || null,
    clienteModo,
    clienteRotulo: clienteModo === "automatico" ? null : clienteRotulo,
    ignorarDocs: [...new Set(ignorar)].join(", ").slice(0, 600) || null,
    conferirSempre: fd.get("conferirSempre") === "sim",
  };
  await db.insert(t.roboTemplateConfig).values({ escritorioId: s.escritorioId, templateId, ...dados }).onDuplicateKeyUpdate({ set: dados });
  await db.delete(t.roboTemplateObrigacoes).where(and(eq(t.roboTemplateObrigacoes.escritorioId, s.escritorioId), eq(t.roboTemplateObrigacoes.templateId, templateId)));
  if (validas.length) await db.insert(t.roboTemplateObrigacoes).values(validas.map((obrigacaoId) => ({ escritorioId: s.escritorioId, templateId, obrigacaoId })));
  revalidatePath("/econtinuo");
  return { ok: true, msg: validas.length ? `Salvo: ${validas.length} obrigação(ões) correspondente(s).` : "Salvo. Sem obrigação, o template fica como Indefinida/Sem uso." };
}

/** Cria ou altera um template próprio do escritório (os do sistema não mudam). */
export async function salvarTemplate(_: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirAdmin();
  const id = Number(fd.get("id")) || 0;
  let descricao = String(fd.get("descricao") ?? "").trim().slice(0, 160);
  if (id && !descricao) descricao = "(template do sistema)"; // template do sistema: descrição não muda
  const mininome = String(fd.get("mininome") ?? "").trim().slice(0, 60) || descricao.slice(0, 60);
  const categoria = String(fd.get("categoria") ?? "OUTROS").trim().toUpperCase().slice(0, 40) || "OUTROS";
  const prioridade = Math.max(0, Math.min(100, Number(fd.get("prioridade")) || 40));
  const regras = limparRegras({
    todas: linhas(fd.get("todas")),
    alguma: linhas(fd.get("alguma")),
    nenhuma: linhas(fd.get("nenhuma")),
    cabecalho: linhas(fd.get("cabecalho")),
    cnpjEmissor: linhas(fd.get("cnpjEmissor")),
    minimo: Number(fd.get("minimo")) || 1,
    assinatura: linhas(fd.get("assinatura")),
    assinaturaMin: Number(fd.get("assinaturaMin")) || undefined,
    rotuloCompetencia: String(fd.get("rotuloCompetencia") ?? ""),
    rotuloVencimento: String(fd.get("rotuloVencimento") ?? ""),
  });
  if (!descricao) return { msg: "Informe a descrição." };
  if (!regras.todas.length && !regras.alguma.length && !regras.cabecalho.length && !regras.cnpjEmissor.length && !regras.assinatura.length) return { msg: "Informe pelo menos um termo (ou o CNPJ do emissor) que identifica o documento." };
  if (id) {
    const [sist] = await db.select({ id: t.roboTemplates.id }).from(t.roboTemplates).where(and(eq(t.roboTemplates.id, id), isNull(t.roboTemplates.escritorioId)));
    if (sist) {
      // template do sistema: guarda a personalização do escritório; o padrão fica intacto
      const pers = { regrasProprias: regras, prioridadePropria: prioridade, inativo: fd.get("ativo") === "nao" };
      await db.insert(t.roboTemplateConfig).values({ escritorioId: s.escritorioId, templateId: id, ...pers }).onDuplicateKeyUpdate({ set: pers });
      revalidatePath("/econtinuo");
      return { ok: true, msg: "Personalização salva. O padrão do sistema continua guardado (botão Restaurar padrão)." };
    }
    const r = await db.update(t.roboTemplates).set({ descricao, mininome, categoria, prioridade, regras, ativo: fd.get("ativo") !== "nao" }).where(and(eq(t.roboTemplates.id, id), eq(t.roboTemplates.escritorioId, s.escritorioId)));
    if ((r as unknown as [{ affectedRows: number }])[0].affectedRows === 0) return { msg: "Só os templates do escritório podem ser alterados." };
    revalidatePath("/econtinuo");
    return { ok: true, msg: "Template salvo." };
  }
  const [ins] = await db.insert(t.roboTemplates).values({ escritorioId: s.escritorioId, descricao, mininome, categoria, prioridade, regras });
  redirect(`/econtinuo/${(ins as unknown as { insertId: number }).insertId}`);
}

async function lerPdfs(fd: FormData, campo: string, max: number): Promise<{ textos: string[]; avisos: string[] } | { erro: string }> {
  const arquivos = fd.getAll(campo).filter((f): f is File => f instanceof File && f.size > 0);
  if (!arquivos.length) return { erro: "Escolha pelo menos um PDF." };
  if (arquivos.length > max) return { erro: `No máximo ${max} PDFs por vez.` };
  const textos: string[] = [];
  const avisos: string[] = [];
  for (const f of arquivos) {
    if (f.size > MAX_PDF) return { erro: `${f.name}: maior que 15 MB.` };
    const buf = Buffer.from(await f.arrayBuffer());
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return { erro: `${f.name}: não é um PDF.` };
    const { texto, obs } = await lerTextoPdf(buf);
    if (texto.replace(/\s/g, "").length < 20) { avisos.push(`${f.name}: ${obs ?? "sem texto legível"}`); continue; }
    if (obs) avisos.push(`${f.name}: ${obs}`);
    textos.push(texto);
  }
  if (!textos.length) return { erro: `Nenhum PDF com texto legível. ${avisos.join(" ")}` };
  return { textos, avisos };
}

export interface ResultadoAprender {
  erro?: string;
  amostras?: number;
  avisos?: string[];
  cabecalho?: string[];
  todas?: string[];
  cnpjs?: { cnpj: string; emTodos: boolean; cliente: string | null }[];
  rotulosCliente?: string[];
  rotulosCodigo?: { rotulo: string; exemplo: string }[];
  assinatura?: string[];
  assinaturaMin?: number;
  rotulosData?: { rotulo: string; exemplo: string }[];
  conflitos?: { descricao: string; prioridade: number }[];
  prioridadeSugerida?: number;
  reconhecidas?: number;
}

/**
 * "Aprender com PDF": lê os PDFs de exemplo e sugere as regras. Nada é gravado (nem os PDFs, que são de clientes).
 * Os nomes dos clientes que aparecem nos exemplos nunca viram termo do template.
 */
export async function aprenderComPdf(fd: FormData): Promise<ResultadoAprender> {
  const s = await exigirAdmin();
  const lidos = await lerPdfs(fd, "amostras", 5);
  if ("erro" in lidos) return { erro: lidos.erro };
  const { textos, avisos } = lidos;
  const docs = [...new Set(textos.flatMap(documentosNoTexto))];
  const clientes = docs.length ? await db.select({ doc: t.empresas.cnpjCpf, nome: t.empresas.razaoSocial, fantasia: t.empresas.nomeFantasia }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), inArray(t.empresas.cnpjCpf, docs))) : [];
  const sug = aprenderComTextos(textos, clientes.flatMap((c) => [c.nome, c.fantasia]));
  const cnpjs = sug.cnpjs.map((c) => ({ ...c, cliente: clientes.find((x) => x.doc === c.cnpj)?.nome ?? null }));
  // emissor sugerido: CNPJ em todos os exemplos que não é de cliente cadastrado
  const emissor = cnpjs.filter((c) => c.emTodos && !c.cliente).map((c) => c.cnpj);
  const regras = limparRegras({ todas: sug.todas, cabecalho: sug.cabecalho, cnpjEmissor: emissor, assinatura: sug.assinatura, assinaturaMin: sug.assinaturaMin });
  const reconhecidas = textos.filter((tx) => avaliarRegras(prepararTexto(tx), regras).ok).length;
  // templates ativos que também reconhecem os exemplos: o novo precisa de prioridade maior
  const outros = new Map<number, { descricao: string; prioridade: number }>();
  const id = Number(fd.get("id")) || 0;
  const ativos = (await templatesAtivos(s.escritorioId)).filter((x) => x.id !== id);
  for (const tx of textos) for (const a of avaliarTemplates(tx, ativos)) if (a.ok) outros.set(a.t.id, { descricao: a.t.descricao, prioridade: a.t.prioridade });
  const conflitos = [...outros.values()].sort((a, b) => b.prioridade - a.prioridade);
  return {
    amostras: textos.length,
    avisos,
    cabecalho: sug.cabecalho,
    todas: sug.todas,
    cnpjs,
    rotulosCliente: sug.rotulosCliente,
    rotulosCodigo: sug.rotulosCodigo,
    assinatura: sug.assinatura,
    assinaturaMin: sug.assinaturaMin,
    rotulosData: sug.rotulosData,
    conflitos,
    prioridadeSugerida: conflitos.length ? Math.min(100, conflitos[0].prioridade + 5) : 40,
    reconhecidas,
  };
}

export interface AvaliacaoTeste { id: number; descricao: string; prioridade: number; ok: boolean; pontos: number; casados: string[]; faltando: string[]; bloqueio: string | null }

export interface LinhaTeste {
  arquivo: string;
  template: string | null;
  empate: string[];
  pontos: number;
  margem: number | null; // pontos do escolhido menos os do 2º reconhecido (null = só ele)
  cliente: { situacao: string; motivo: string; nomes: string[] } | null;
  competencia: string | null;
  vencimento: string | null;
  problemas: string[];
  resultado: "automatico" | "conferir" | "nao_reconhecido";
  avaliacoes: AvaliacaoTeste[];
  avisos: string[];
}

export interface ResultadoTeste { msg?: string; linhas?: LinhaTeste[] }

/**
 * Testa até 20 PDFs contra os templates sem gravar nada. Para cada um: template escolhido (ou empate),
 * margem para o segundo colocado, cliente, competência, vencimento e se o robô faria sozinho ou mandaria conferir.
 */
export async function testarDocumento(_: ResultadoTeste | null, fd: FormData): Promise<ResultadoTeste> {
  const s = await exigirAdmin();
  const arquivos = fd.getAll("arquivo").filter((f): f is File => f instanceof File && f.size > 0);
  if (!arquivos.length) return { msg: "Escolha pelo menos um PDF." };
  if (arquivos.length > 20) return { msg: "No máximo 20 PDFs por teste." };
  const ativos = await templatesAtivos(s.escritorioId);
  const cfgs = await db.select().from(t.roboTemplateConfig).where(eq(t.roboTemplateConfig.escritorioId, s.escritorioId));
  const linhasOut: LinhaTeste[] = [];
  for (const f of arquivos) {
    const um = new FormData();
    um.append("arquivo", f);
    const lidos = await lerPdfs(um, "arquivo", 1);
    const base = { arquivo: f.name, template: null, empate: [], pontos: 0, margem: null, cliente: null, competencia: null, vencimento: null, problemas: [], avaliacoes: [], avisos: [] };
    if ("erro" in lidos) { linhasOut.push({ ...base, resultado: "nao_reconhecido", avisos: [lidos.erro] }); continue; }
    const texto = lidos.textos[0];
    const esc = escolherTemplate(texto, ativos);
    const avaliacoes = esc.avaliacoes.filter((a) => a.ok || a.casados.length).slice(0, 8).map((a) => ({ id: a.t.id, descricao: a.t.descricao, prioridade: a.t.prioridade, ok: a.ok, pontos: a.pontos, casados: a.casados, faltando: a.faltando, bloqueio: a.bloqueio }));
    if (esc.empate.length) { linhasOut.push({ ...base, empate: esc.empate.map((x) => x.descricao), resultado: "conferir", avaliacoes, avisos: lidos.avisos }); continue; }
    if (!esc.t) { linhasOut.push({ ...base, resultado: "nao_reconhecido", avaliacoes, avisos: lidos.avisos }); continue; }
    const tpl = esc.t;
    const oks = esc.avaliacoes.filter((a) => a.ok);
    const cfg = cfgs.find((c) => c.templateId === tpl.id);
    const cli = await identificarClienteDoc(s.escritorioId, texto, regraCliente(cfg, tpl));
    const datas = datasDoDocumento(texto, tpl);
    const automatico = cli.situacao === "ok" && !cfg?.conferirSempre && !datas.problemas.length;
    const problemas = [...datas.problemas, ...(cfg?.conferirSempre ? ["template configurado para sempre conferir"] : [])];
    const avisos = [...lidos.avisos];
    if (automatico) avisos.unshift(`cópia local: ${montarCaminho(cfg?.caminhoLocal, { empresa: cli.nomes[0] ?? "", departamento: "[Departamento]", tipo: cfg?.mininome || tpl.mininome, competencia: datas.competencia, nome: f.name })}`);
    linhasOut.push({
      ...base,
      template: tpl.descricao,
      pontos: oks[0].pontos,
      margem: oks.length > 1 ? oks[0].pontos - oks[1].pontos : null,
      cliente: { situacao: cli.situacao, motivo: cli.motivo, nomes: cli.nomes },
      competencia: datas.competencia,
      vencimento: datas.vencimento,
      problemas,
      resultado: automatico ? "automatico" : "conferir",
      avaliacoes,
      avisos,
    });
  }
  return { linhas: linhasOut };
}

// ---------------- códigos de clientes (instalação, RGI, inscrição...) ----------------

export async function salvarCodigoCliente(_: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirAdmin();
  const empresaId = Number(fd.get("empresaId"));
  const codigo = normalizarCodigo(String(fd.get("codigo") ?? "")).slice(0, 40);
  const descricao = String(fd.get("descricao") ?? "").trim().slice(0, 120) || null;
  if (!empresaId) return { msg: "Escolha o cliente." };
  if (codigo.length < 3) return { msg: "Informe o código (pelo menos 3 letras ou números)." };
  const [emp] = await db.select({ id: t.empresas.id }).from(t.empresas).where(and(eq(t.empresas.id, empresaId), eq(t.empresas.escritorioId, s.escritorioId)));
  if (!emp) return { msg: "Cliente não encontrado." };
  const [ja] = await db
    .select({ empresaId: t.empresaCodigosDocumento.empresaId, nome: t.empresas.razaoSocial })
    .from(t.empresaCodigosDocumento)
    .innerJoin(t.empresas, eq(t.empresas.id, t.empresaCodigosDocumento.empresaId))
    .where(and(eq(t.empresaCodigosDocumento.escritorioId, s.escritorioId), eq(t.empresaCodigosDocumento.codigo, codigo)));
  if (ja) return { msg: ja.empresaId === empresaId ? `O código ${codigo} já está ligado a este cliente.` : `O código ${codigo} já está ligado a ${ja.nome}. Um código só pode ser de um cliente.` };
  await db.insert(t.empresaCodigosDocumento).values({ escritorioId: s.escritorioId, empresaId, codigo, descricao });
  revalidatePath("/econtinuo/codigos");
  return { ok: true, msg: `Código ${codigo} ligado ao cliente.` };
}

export async function excluirCodigoCliente(fd: FormData): Promise<void> {
  const s = await exigirAdmin();
  const id = Number(fd.get("id"));
  if (id) await db.delete(t.empresaCodigosDocumento).where(and(eq(t.empresaCodigosDocumento.id, id), eq(t.empresaCodigosDocumento.escritorioId, s.escritorioId)));
  revalidatePath("/econtinuo/codigos");
}

/** Volta um template do sistema ao padrão (apaga regras/prioridade próprias e o religa). */
export async function restaurarPadrao(fd: FormData): Promise<void> {
  const s = await exigirAdmin();
  const id = Number(fd.get("id"));
  if (!id) return;
  await db.update(t.roboTemplateConfig).set({ regrasProprias: null, prioridadePropria: null, inativo: false }).where(and(eq(t.roboTemplateConfig.escritorioId, s.escritorioId), eq(t.roboTemplateConfig.templateId, id)));
  revalidatePath("/econtinuo");
  revalidatePath(`/econtinuo/${id}`);
}
