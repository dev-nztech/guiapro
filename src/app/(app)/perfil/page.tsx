import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { rotulosTipo } from "@/lib/permissoes";
import { descreverJanela } from "@/lib/acesso";
import { SenhaForm } from "./form";
import { DuasEtapas, EmailEnvio } from "./seguranca";

export default async function PerfilPage() {
  const s = await exigirSessao();
  const [u] = await db.select().from(t.usuarios).where(eq(t.usuarios.id, s.userId)).limit(1);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Meu perfil</h1>
      <p className="text-sm text-text-muted">
        {s.nome} · {s.papel === "admin" ? "Administrador" : rotulosTipo[s.tipo]} · login {u.email}
        {s.papel !== "admin" && (u.acessoDias || u.acessoInicio) ? ` · acesso: ${descreverJanela({ dias: u.acessoDias, inicio: u.acessoInicio, fim: u.acessoFim })}` : ""}
      </p>
      <SenhaForm />
      <DuasEtapas ativo={u.totpAtivo} />
      <EmailEnvio v={{ smtpHost: u.smtpHost ?? "", smtpPorta: u.smtpPorta, smtpUsuario: u.smtpUsuario ?? "", temSenha: Boolean(u.smtpSenha), emailAssinatura: u.emailAssinatura ?? "", emailCco: u.emailCco ?? "" }} />
    </div>
  );
}
