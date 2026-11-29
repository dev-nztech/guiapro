"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { lerDadosGuia } from "@/lib/guia-leitor";
import { lerTextoPdf } from "@/lib/leitor-servico";
import { templatesAtivos } from "@/lib/robo-documentos";
import { identificarTemplate, lerCpfs, lerPeriodo, limparRegras, montarCaminho } from "@/lib/robo-templates";

export type Estado = { ok?: boolean; msg?: string } | null;

async function exigirAdmin() {
  const s = await exigirSessao();
  if (!s.perm.configuracoes) throw new Error("Sem permissão.");
  return s;
}

const linhas = (v: FormDataEntryValue | null) => String(v ?? "").split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);

/** Configuração do escritório para um template (obrigações, cópia local, e-mail, reenvio...). */
export async function salvarConfigTemplate(_: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirAdmin();
  const templateId = Number(fd.get("templateId"));
  const [tpl] = await db.select({ id: t.roboTemplates.id }).from(t.roboTemplates).where(and(eq(t.roboTemplates.id, templateId), or(isNull(t.roboTemplates.escritorioId), eq(t.roboTemplates.escritorioId, s.escritorioId))));
  if (!tpl) return { msg: "Template não encontrado." };
  const obrigs = fd.getAll("obrigacoes").map(Number).filter((n) => n > 0);
  const validas = obrigs.length ? (await db.select({ id: t.obrigacoes.id }).from(t.obrigacoes).where(and(eq(t.obrigacoes.escritorioId, s.escritorioId), inArray(t.obrigacoes.id, obrigs)))).map((x) => x.id) : [];
  const aoReenviar = String(fd.get("aoReenviar"));
  const dados = {
    copiaLocal: fd.get("copiaLocal") === "sim",
    enviaEmail: fd.get("enviaEmail") === "sim",
    mininome: String(fd.get("mininome") ?? "").trim().slice(0, 60) || null,
    caminhoLocal: String(fd.get("caminhoLocal") ?? "").trim().slice(0, 255) || null,
    aoReenviar: (t.aoReenviar as readonly string[]).includes(aoReenviar) ? (aoReenviar as (typeof t.aoReenviar)[number]) : "ignora",
    semDemanda: fd.get("semDemanda") === "cria" ? ("cria" as const) : ("ignora" as const),
    anteciparVencimento: fd.get("antecipar") === "sim",
    mensagemAntecipado: String(fd.get("mensagemAntecipado") ?? "").trim().slice(0, 255) || null,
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
  const descricao = String(fd.get("descricao") ?? "").trim().slice(0, 160);
  const mininome = String(fd.get("mininome") ?? "").trim().slice(0, 60) || descricao.slice(0, 60);
  const categoria = String(fd.get("categoria") ?? "OUTROS").trim().toUpperCase().slice(0, 40) || "OUTROS";
  const prioridade = Math.max(0, Math.min(100, Number(fd.get("prioridade")) || 40));
  const regras = limparRegras({ todas: linhas(fd.get("todas")), alguma: linhas(fd.get("alguma")), nenhuma: linhas(fd.get("nenhuma")) });
  if (!descricao) return { msg: "Informe a descrição." };
  if (!regras.todas.length && !regras.alguma.length) return { msg: "Informe pelo menos um termo que identifica o documento." };
  if (id) {
    const r = await db.update(t.roboTemplates).set({ descricao, mininome, categoria, prioridade, regras, ativo: fd.get("ativo") !== "nao" }).where(and(eq(t.roboTemplates.id, id), eq(t.roboTemplates.escritorioId, s.escritorioId)));
    if ((r as unknown as [{ affectedRows: number }])[0].affectedRows === 0) return { msg: "Só os templates do escritório podem ser alterados." };
    revalidatePath("/econtinuo");
    return { ok: true, msg: "Template salvo." };
  }
  const [ins] = await db.insert(t.roboTemplates).values({ escritorioId: s.escritorioId, descricao, mininome, categoria, prioridade, regras });
  redirect(`/econtinuo/${(ins as unknown as { insertId: number }).insertId}`);
}

/** Testa um PDF contra os templates sem gravar nada. */
export async function testarDocumento(_: Estado, fd: FormData): Promise<Estado> {
  const s = await exigirAdmin();
  const f = fd.get("arquivo");
  if (!(f instanceof File) || !f.size) return { msg: "Escolha um PDF." };
  const { texto, obs } = await lerTextoPdf(Buffer.from(await f.arrayBuffer()));
  if (!texto.trim()) return { msg: obs ?? "Não consegui ler texto do PDF." };
  const tpl = identificarTemplate(texto, await templatesAtivos(s.escritorioId));
  const g = lerDadosGuia(texto);
  const ehGuia = tpl?.categoria === "GUIA";
  const comp = ehGuia ? (g.competencia ?? lerPeriodo(texto)) : (lerPeriodo(texto) ?? g.competencia);
  if (!ehGuia) g.vencimento = null;
  const docs = [...g.cnpjs, ...lerCpfs(texto)];
  const emp = docs.length ? (await db.select({ nome: t.empresas.razaoSocial, doc: t.empresas.cnpjCpf }).from(t.empresas).where(and(eq(t.empresas.escritorioId, s.escritorioId), inArray(t.empresas.cnpjCpf, docs)))).sort((a, b) => docs.indexOf(a.doc) - docs.indexOf(b.doc))[0] : undefined;
  const partes = [
    tpl ? `Template: ${tpl.descricao}` : "Nenhum template reconhece este documento",
    `empresa: ${emp?.nome ?? (docs.length ? "CNPJ/CPF não cadastrado" : "sem CNPJ/CPF")}`,
    `competência: ${comp ? comp.slice(5, 7) + "/" + comp.slice(0, 4) : "não encontrada"}`,
    g.vencimento ? `vencimento: ${g.vencimento.split("-").reverse().join("/")}` : null,
    tpl && emp ? `cópia local: ${montarCaminho(null, { empresa: emp.nome, departamento: "[Departamento]", tipo: tpl.mininome, competencia: comp, nome: f.name })}` : null,
    obs,
  ].filter(Boolean);
  return { ok: !!tpl, msg: partes.join(" · ") + "." };
}
