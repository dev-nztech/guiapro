import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPermissao } from "@/data/sessao";
import { acoesDoUsuario, listarUsuarios, logsDoUsuario, obterUsuario, opcoesRestricao } from "@/data/usuarios";
import { UsuarioForm } from "../form";
import { CopiarPermissoes } from "../copiar";
import { ContaMicrosoft } from "../microsoft";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const rotuloLog: Record<string, string> = {
  login: "Entrou",
  login_falhou: "Tentativa de login falhou",
  fora_do_horario: "Login recusado: fora do horário",
  codigo_2fa_falhou: "Código de verificação errado",
  "2fa_ativado": "Ativou a verificação em duas etapas",
  "2fa_desativado": "Verificação em duas etapas removida",
  senha_alterada: "Alterou a senha",
  permissoes_copiadas: "Permissões copiadas",
};

export default async function EditarUsuarioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string }> }) {
  const s = await exigirPermissao((p) => p.usuarios);
  const { id } = await params;
  const aba = (await searchParams).aba === "log" ? "log" : "dados";
  const u = await obterUsuario(s, Number(id));
  if (!u) notFound();
  const abaLink = (a: string, rot: string) => (
    <Link href={`/usuarios/${u.id}${a === "log" ? "?aba=log" : ""}`} className={`border-b-2 px-3 py-2 text-sm ${aba === a ? "border-accent font-semibold" : "border-transparent text-text-muted hover:text-text"}`}>{rot}</Link>
  );
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">{u.nome}</h1>
      <nav className="flex gap-1 border-b border-border" aria-label="Abas do usuário">{abaLink("dados", "Dados e permissões")}{abaLink("log", "Acessos e ações")}</nav>
      {aba === "dados" ? <Dados s={s} u={u} /> : <Log s={s} id={u.id} />}
    </div>
  );
}

async function Dados({ s, u }: { s: Awaited<ReturnType<typeof exigirPermissao>>; u: NonNullable<Awaited<ReturnType<typeof obterUsuario>>> }) {
  const [opcoes, todos, [ms]] = await Promise.all([
    opcoesRestricao(s),
    listarUsuarios(s),
    db.select({ oid: t.usuarios.azureOid }).from(t.usuarios).where(and(eq(t.usuarios.id, u.id), eq(t.usuarios.escritorioId, s.escritorioId))).limit(1),
  ]);
  return (
    <>
      {u.papel !== "admin" && <CopiarPermissoes para={u.id} usuarios={todos.filter((x) => x.id !== u.id && x.ativo).map((x) => ({ id: x.id, nome: x.nome }))} />}
      <UsuarioForm inicial={u} opcoes={opcoes} />
      <ContaMicrosoft id={u.id} vinculada={Boolean(ms?.oid)} />
    </>
  );
}

async function Log({ s, id }: { s: Awaited<ReturnType<typeof exigirPermissao>>; id: number }) {
  const [logs, acoes] = await Promise.all([logsDoUsuario(s, id), acoesDoUsuario(s, id)]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-lg bg-surface p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold">Acessos (últimos 100)</h2>
        {logs.length === 0 && <p className="text-sm text-text-muted">Nenhum registro ainda.</p>}
        <ul className="divide-y divide-border text-xs">
          {logs.map((l) => (
            <li key={l.id} className="flex flex-wrap gap-2 py-1.5">
              <span className="w-28 text-text-muted">{dataHora.format(l.createdAt)}</span>
              <span className={l.acao === "login" ? "" : "font-semibold"}>{rotuloLog[l.acao] ?? l.acao}</span>
              <span className="text-text-muted">{l.ip ?? ""}{l.detalhe ? ` · ${l.detalhe}` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-lg bg-surface p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold">Ações recentes</h2>
        {acoes.length === 0 && <p className="text-sm text-text-muted">Nenhuma ação registrada.</p>}
        <ul className="divide-y divide-border text-xs">
          {acoes.map((a, i) => (
            <li key={i} className="flex flex-wrap gap-2 py-1.5">
              <span className="w-28 text-text-muted">{dataHora.format(a.quando)}</span>
              <span className="w-16 text-text-muted">{a.area}</span>
              <span className="font-semibold">{a.acao.replace(/_/g, " ")}</span>
              <Link href={a.link} className="text-link hover:underline">{a.alvo}</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
