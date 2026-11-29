import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { autenticarApi, erroApi, json } from "@/lib/api-token";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const id = Number((await params).id);
  const [e] = await db
    .select({
      id: t.empresas.id,
      codigo: t.empresas.codigoInterno,
      cnpj_cpf: t.empresas.cnpjCpf,
      razao_social: t.empresas.razaoSocial,
      nome_fantasia: t.empresas.nomeFantasia,
      inscricao_estadual: t.empresas.inscricaoEstadual,
      inscricao_municipal: t.empresas.inscricaoMunicipal,
      endereco: t.empresas.endereco,
      numero: t.empresas.numero,
      complemento: t.empresas.complemento,
      bairro: t.empresas.bairro,
      cep: t.empresas.cep,
      cidade: t.empresas.cidade,
      uf: t.empresas.uf,
      municipio_ibge: t.empresas.municipioIbge,
      regime: t.regimesTributarios.nome,
      grupo: t.empresas.grupo,
      ativa: t.empresas.ativa,
      cliente_desde: t.empresas.clienteDesde,
      data_abertura: t.empresas.dataAbertura,
    })
    .from(t.empresas)
    .leftJoin(t.regimesTributarios, eq(t.regimesTributarios.id, t.empresas.regimeId))
    .where(and(eq(t.empresas.id, id), eq(t.empresas.escritorioId, ctx.escritorioId)));
  if (!e) return erroApi(404, "Empresa não encontrada.");
  const contatos = await db
    .select({ id: t.contatos.id, nome: t.contatos.nome, cargo: t.contatos.cargo, email: t.contatos.email, telefone: t.contatos.telefone, whatsapp: t.contatos.whatsapp, recebe_guias: t.contatos.recebeGuias })
    .from(t.contatos)
    .where(eq(t.contatos.empresaId, id));
  return json({ ...e, contatos });
}
