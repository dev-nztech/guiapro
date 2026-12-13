import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { situacaoSegredo } from "@/lib/login-microsoft";
import { Microsoft365Form, RemoverMicrosoft365 } from "./form";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const dataCurta = (iso: string) => iso.split("-").reverse().join("/");
const MODOS: Record<string, string> = { desligado: "Desligado", cadastrados: "Só usuários cadastrados", automatico: "Qualquer conta da organização (cria Contador)" };

export default async function Microsoft365Page() {
  const s = await exigirPermissao((p) => p.configuracoes);
  const [[cfg], [vinc]] = await Promise.all([
    db.select().from(t.microsoft365).where(eq(t.microsoft365.escritorioId, s.escritorioId)).limit(1),
    db.select({ n: sql<number>`COUNT(*)` }).from(t.usuarios).where(and(eq(t.usuarios.escritorioId, s.escritorioId), isNotNull(t.usuarios.azureOid))),
  ]);
  const urlRetorno = `${(process.env.APP_URL ?? process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/auth/callback/microsoft-${s.escritorioId}`;
  const segredo = situacaoSegredo(cfg?.segredoVence ?? null, hojeIso());

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Microsoft 365</h1>
        <p className="text-sm text-text-muted">Login da equipe do escritório com a conta Microsoft (Entra ID). Os clientes continuam entrando no portal com o login deles.</p>
      </div>

      {cfg && (
        <section className="grid gap-4 rounded-lg bg-surface p-5 text-sm shadow-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs text-text-muted">Situação</p><p className="font-semibold">{MODOS[cfg.modo]}</p></div>
          <div><p className="text-xs text-text-muted">Última conexão testada</p><p className={`font-semibold ${cfg.testadoEm ? "text-success" : "text-danger"}`}>{cfg.testadoEm ? dataHora.format(cfg.testadoEm) : "falhou ou não testada"}</p></div>
          <div>
            <p className="text-xs text-text-muted">Segredo do cliente</p>
            <p className={`font-semibold ${segredo.nivel === "vencido" ? "text-danger" : segredo.nivel === "atencao" ? "text-status-pendente-fg" : ""}`}>
              {segredo.nivel === "sem_data" ? "vencimento não informado" : segredo.nivel === "vencido" ? `venceu em ${dataCurta(cfg.segredoVence!)}` : `vence em ${dataCurta(cfg.segredoVence!)} (${segredo.dias} dias)`}
            </p>
          </div>
          <div><p className="text-xs text-text-muted">Usuários com conta vinculada</p><p className="font-semibold">{Number(vinc?.n ?? 0)}</p></div>
        </section>
      )}
      {(segredo.nivel === "vencido" || segredo.nivel === "atencao") && (
        <p role="alert" className="rounded-lg bg-status-atrasada-bg p-3 text-sm text-status-atrasada-fg">
          {segredo.nivel === "vencido"
            ? "O segredo do cliente venceu: ninguém consegue entrar com Microsoft. Crie um segredo novo no Azure e salve o valor aqui."
            : `O segredo do cliente vence em ${segredo.dias} dia(s). Crie um segredo novo no Azure e salve o valor aqui antes disso.`}
        </p>
      )}

      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold">Credenciais e acesso</h2>
        <Microsoft365Form v={{ tenantId: cfg?.tenantId ?? "", clientId: cfg?.clientId ?? "", segredoFinal: cfg?.segredoFinal ?? null, segredoVence: cfg?.segredoVence ?? "", modo: cfg?.modo ?? "desligado" }} />
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 text-sm shadow-sm">
        <h2 className="font-semibold">Como funciona o acesso</h2>
        <ul className="list-disc space-y-1 pl-5 text-text-muted">
          <li>Só entram contas da organização (do locatário informado). Contas pessoais e de outras empresas são recusadas.</li>
          <li>Usuário já cadastrado entra se o e-mail for o mesmo da conta Microsoft; no primeiro acesso a conta fica vinculada a ele.</li>
          <li>No modo &quot;qualquer conta da organização&quot;, quem entra pela primeira vez vira usuário <b>Contador</b>, sem departamentos nem tags; ajuste depois em Usuários e permissões. Contas convidadas (#EXT#) não são cadastradas.</li>
          <li>Usuário inativo nunca entra. O horário de acesso do usuário também vale. O login com senha continua funcionando para todos.</li>
        </ul>
      </section>

      <details className="rounded-lg bg-surface p-5 text-sm shadow-sm">
        <summary className="cursor-pointer font-semibold">Como registrar o aplicativo no Azure</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>No portal do Azure, abra <b>Microsoft Entra ID → Registros de aplicativo → Novo registro</b>. Nome sugerido: GuiaPro.</li>
          <li>Em <b>Tipos de conta com suporte</b>, escolha <b>Somente contas neste diretório organizacional</b>.</li>
          <li>Em <b>URI de redirecionamento</b>, escolha <b>Web</b> e cole: <code className="select-all break-all rounded bg-surface-alt px-1">{urlRetorno}</code></li>
          <li>Depois de registrar, copie da <b>Visão geral</b> o <b>ID do aplicativo (cliente)</b> e o <b>ID do diretório (locatário)</b>.</li>
          <li>Em <b>Certificados e segredos → Novo segredo do cliente</b>, crie o segredo e copie o <b>Valor</b> (só aparece nessa hora) e a data de vencimento.</li>
          <li>Preencha acima, clique em <b>Testar conexão</b> e depois em <b>Salvar</b>. Não é preciso dar nenhuma permissão extra de API: o GuiaPro só lê nome e e-mail de quem entra.</li>
        </ol>
      </details>

      {cfg && (
        <section className="rounded-lg border border-danger/40 bg-surface p-5 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold text-danger">Remover integração</h2>
          <RemoverMicrosoft365 />
        </section>
      )}
    </div>
  );
}
