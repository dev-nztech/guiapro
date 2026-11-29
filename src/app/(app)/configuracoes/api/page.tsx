import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { NovoToken, Revogar } from "./forms";

export const metadata = { title: "API" };
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

const rotas: [string, string, string][] = [
  ["GET", "/api/v1/empresas", "Lista empresas. Filtros: ativa=1|0, cnpj, q (nome). Paginação: pagina, por_pagina (até 500)."],
  ["GET", "/api/v1/empresas/{id}", "Cadastro completo da empresa com contatos."],
  ["GET", "/api/v1/obrigacoes", "Obrigações cadastradas."],
  ["GET", "/api/v1/demandas", "Demandas. Filtros: status (pendente, entregue, dispensada, justificada; pode repetir), empresa_id, cnpj, obrigacao_id, competencia=AAAA-MM, vencimento_de, vencimento_ate (AAAA-MM-DD)."],
  ["GET", "/api/v1/demandas/{id}", "Demanda com anexos (sem o arquivo)."],
  ["POST", "/api/v1/demandas/{id}/baixa", "Dá baixa numa demanda em aberto. Corpo JSON opcional: {\"protocolo\": \"...\", \"comentario\": \"...\"}. Exige token com permissão de baixa. Não envia e-mail."],
  ["GET", "/api/v1/processos", "Processos. Filtros: status (em_andamento, concluido, suspenso, desistencia), empresa_id."],
  ["GET", "/api/v1/certificados", "Certificados digitais com dias_para_vencer."],
];

export default async function ApiPage() {
  const s = await exigirPermissao((p) => p.configuracoes);
  const tokens = await db
    .select({ id: t.apiTokens.id, nome: t.apiTokens.nome, prefixo: t.apiTokens.prefixo, escopo: t.apiTokens.escopo, usos: t.apiTokens.usos, ultimoUso: t.apiTokens.ultimoUso, revogadoEm: t.apiTokens.revogadoEm, criadoEm: t.apiTokens.createdAt, autor: t.usuarios.nome })
    .from(t.apiTokens)
    .leftJoin(t.usuarios, eq(t.usuarios.id, t.apiTokens.criadoPor))
    .where(eq(t.apiTokens.escritorioId, s.escritorioId))
    .orderBy(desc(t.apiTokens.id));
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <Link href="/configuracoes" className="text-sm text-link hover:underline">‹ Configurações</Link>
        <h1 className="text-lg font-semibold">API</h1>
        <p className="text-sm text-text-muted">Para integrar com BI, planilhas, robôs e outros sistemas. Cada sistema deve ter o seu token; revogue quando parar de usar.</p>
      </div>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Novo token</h2>
        <NovoToken />
      </section>

      <section className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs text-text-muted">
              <tr><th className="px-3 py-2">Nome</th><th className="px-3 py-2">Token</th><th className="px-3 py-2">Permissão</th><th className="px-3 py-2">Uso</th><th className="px-3 py-2">Criado</th><th className="px-3 py-2" /></tr>
            </thead>
            <tbody>
              {tokens.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-text-muted">Nenhum token.</td></tr>}
              {tokens.map((k) => (
                <tr key={k.id} className={`border-b border-border last:border-0 ${k.revogadoEm ? "text-text-muted" : ""}`}>
                  <td className="px-3 py-2 font-semibold">{k.nome}</td>
                  <td className="px-3 py-2 font-mono text-xs">{k.prefixo}…</td>
                  <td className="px-3 py-2">{k.escopo === "escrita" ? "Leitura e baixa" : "Leitura"}</td>
                  <td className="px-3 py-2 text-xs">{k.usos} chamada(s){k.ultimoUso ? ` · última ${dataHora.format(k.ultimoUso)}` : ""}</td>
                  <td className="px-3 py-2 text-xs">{dataHora.format(k.criadoEm)}{k.autor ? ` · ${k.autor}` : ""}</td>
                  <td className="px-3 py-2 text-right">{k.revogadoEm ? <span className="text-xs">revogado em {dataHora.format(k.revogadoEm)}</span> : <Revogar id={k.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Como usar</h2>
        <p className="text-sm">Envie o token no cabeçalho <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>. Respostas em JSON, datas em AAAA-MM-DD, limite de 120 chamadas por minuto por token.</p>
        <pre className="overflow-x-auto rounded-md bg-sidebar p-3 font-mono text-xs text-sidebar-text">{`curl -H "Authorization: Bearer pe_..." "${base}/api/v1/demandas?status=pendente&vencimento_ate=2026-12-31"

curl -X POST -H "Authorization: Bearer pe_..." -H "Content-Type: application/json" \\
     -d '{"protocolo":"123456"}' "${base}/api/v1/demandas/42/baixa"`}</pre>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-sm">
            <tbody>
              {rotas.map(([m, r, d]) => (
                <tr key={m + r} className="border-b border-border align-top last:border-0">
                  <td className="py-2 pr-3 font-mono text-xs font-semibold">{m}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{r}</td>
                  <td className="py-2 text-xs">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-text-muted">Erros: 400 parâmetro inválido, 401 token ausente/inválido, 403 sem permissão, 404 não encontrado, 409 demanda já baixada, 429 limite de chamadas.</p>
      </section>
    </div>
  );
}
