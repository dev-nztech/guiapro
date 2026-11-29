"use server";
import { exigirPermissao } from "@/data/sessao";

type Resultado = { ok: boolean; msg?: string; situacao?: string; dados?: Record<string, string | null> };

/** Consulta pública de CNPJ (BrasilAPI, que espelha os dados abertos da Receita Federal). */
export async function consultarCnpj(doc: string): Promise<Resultado> {
  await exigirPermissao((p) => p.empresas >= 2);
  const cnpj = doc.replace(/\D/g, "");
  if (cnpj.length !== 14) return { ok: false, msg: "Informe um CNPJ com 14 dígitos." };
  let r: Response;
  try {
    r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { headers: { "User-Agent": "prazos-entregas" }, signal: AbortSignal.timeout(15000), cache: "no-store" });
  } catch {
    return { ok: false, msg: "Não foi possível consultar agora (sem internet ou serviço fora do ar)." };
  }
  if (r.status === 404) return { ok: false, msg: "CNPJ não encontrado na Receita." };
  if (!r.ok) return { ok: false, msg: `Consulta falhou (${r.status}). Tente de novo em instantes.` };
  const j = (await r.json()) as Record<string, unknown>;
  const s = (k: string) => (j[k] == null || j[k] === "" ? null : String(j[k]));
  const tel = s("ddd_telefone_1");
  return {
    ok: true,
    situacao: s("descricao_situacao_cadastral") ?? undefined,
    dados: {
      razaoSocial: s("razao_social"),
      nomeFantasia: s("nome_fantasia"),
      endereco: [s("descricao_tipo_de_logradouro"), s("logradouro")].filter(Boolean).join(" ") || null,
      numero: s("numero"),
      complemento: s("complemento"),
      bairro: s("bairro"),
      cep: s("cep"),
      cidade: s("municipio"),
      uf: s("uf"),
      municipioIbge: s("codigo_municipio_ibge"),
      telefones: tel ? tel.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3") : null,
      dataAbertura: s("data_inicio_atividade"),
    },
  };
}
