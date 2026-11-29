import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirPermissao } from "@/data/sessao";
import { listarUsuariosAtivos } from "@/data/cadastros";
import Link from "next/link";
import { AcoesDepartamento, ConfiguracoesForm, DepartamentoLinha, IntegracoesForm, LogoForm, RegrasGeraisForm, ModeloEmailForm, RegimeLinha } from "./client";
import { WhatsappIntegracao } from "./whatsapp";
import { modelosPadrao, variaveisModelo } from "@/lib/modelos-email";
import { sql } from "drizzle-orm";

export default async function ConfiguracoesPage() {
  const s = await exigirPermissao((p) => p.configuracoes || p.departamentos >= 2);
  const [deptos, usuarios, [cfg], regimes, modelos, gestores, modelosWa, [contaWa]] = await Promise.all([
    db.select().from(t.departamentos).where(eq(t.departamentos.escritorioId, s.escritorioId)).orderBy(t.departamentos.nome),
    listarUsuariosAtivos(s),
    db.select().from(t.configuracoes).where(eq(t.configuracoes.escritorioId, s.escritorioId)).limit(1),
    db
      .select({
        id: t.regimesTributarios.id,
        nome: t.regimesTributarios.nome,
        ativo: t.regimesTributarios.ativo,
        obrigacoes: sql<number>`(SELECT COUNT(*) FROM regime_obrigacoes ro WHERE ro.regime_id = ${t.regimesTributarios.id})`,
      })
      .from(t.regimesTributarios)
      .where(eq(t.regimesTributarios.escritorioId, s.escritorioId))
      .orderBy(t.regimesTributarios.nome),
    db.select().from(t.modelosEmail).where(eq(t.modelosEmail.escritorioId, s.escritorioId)),
    db.select({ departamentoId: t.departamentoGestores.departamentoId, usuarioId: t.departamentoGestores.usuarioId })
      .from(t.departamentoGestores)
      .innerJoin(t.departamentos, eq(t.departamentos.id, t.departamentoGestores.departamentoId))
      .where(eq(t.departamentos.escritorioId, s.escritorioId)),
    db
      .select({ tipo: t.whatsappModelos.tipo, template: t.whatsappModelos.template, idioma: t.whatsappModelos.idioma, ativo: t.whatsappModelos.ativo, formato: t.whatsappModelos.formato, verificadoEm: t.whatsappModelos.verificadoEm })
      .from(t.whatsappModelos)
      .where(eq(t.whatsappModelos.escritorioId, s.escritorioId)),
    // nunca o token: só os 4 últimos caracteres
    db
      .select({ tokenFinal: t.whatsappConta.tokenFinal, phoneNumberId: t.whatsappConta.phoneNumberId, businessAccountId: t.whatsappConta.businessAccountId, apiVersao: t.whatsappConta.apiVersao, testadoEm: t.whatsappConta.testadoEm, numeroExibicao: t.whatsappConta.numeroExibicao })
      .from(t.whatsappConta)
      .where(eq(t.whatsappConta.escritorioId, s.escritorioId))
      .limit(1),
  ]);
  const modelo = (tipo: "guia" | "guias_agrupadas") => modelos.find((m) => m.tipo === tipo);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Configurações</h1>
      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Regras do escritório</h2>
        <ConfiguracoesForm
          protocoloVazio={cfg?.protocoloVazio ?? "considerar_entregue"}
          janelaGeracaoMeses={cfg?.janelaGeracaoMeses ?? 2}
          responsavelAoOk={cfg?.responsavelAoOk ?? "manter"}
          envioPadrao={cfg?.envioPadrao ?? "nao"}
          remetenteNome={cfg?.remetenteNome ?? ""}
          remetenteEmail={cfg?.remetenteEmail ?? ""}
        />
      </section>
      {s.perm.configuracoes && (
        <section className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Clientes, expediente e marca</h2>
          <RegrasGeraisForm
            v={{
              lembreteVencDias: cfg?.lembreteVencDias ?? 0,
              envelopeRegra: cfg?.envelopeRegra ?? "algum",
              expedienteInicio: cfg?.expedienteInicio ?? "08:00:00",
              expedienteFim: cfg?.expedienteFim ?? "18:00:00",
              expedienteMinutos: cfg?.expedienteMinutos ?? 480,
              npsAtivo: cfg?.npsAtivo ?? true,
            }}
          />
          <div className="border-t border-border pt-4">
            <LogoForm temLogo={Boolean(cfg?.logoPath)} escritorioId={s.escritorioId} />
          </div>
        </section>
      )}
      {s.perm.configuracoes && (
        <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Integrações</h2>
            <nav aria-label="Integrações" className="flex gap-4 text-sm">
              <Link href="/configuracoes/api" className="text-link hover:underline">API e tokens</Link>
              <Link href="/configuracoes/armazenamento" className="text-link hover:underline">Armazenamento e backup</Link>
              <Link href="/certificados" className="text-link hover:underline">Certificados</Link>
            </nav>
          </div>
          <IntegracoesForm certAvisoDias={cfg?.certAvisoDias ?? "30,15,5"} />
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">WhatsApp (Cloud API da Meta)</h3>
            <WhatsappIntegracao
              conta={{
                tokenFinal: contaWa?.tokenFinal ?? null,
                phoneNumberId: contaWa?.phoneNumberId ?? "",
                businessAccountId: contaWa?.businessAccountId ?? "",
                apiVersao: contaWa?.apiVersao ?? "v21.0",
                testadoEm: contaWa?.testadoEm ? contaWa.testadoEm.toISOString() : null,
                numeroExibicao: contaWa?.numeroExibicao ?? null,
              }}
              modelos={modelosWa.map((m) => ({ ...m, verificadoEm: m.verificadoEm ? m.verificadoEm.toISOString() : null }))}
            />
          </div>
        </section>
      )}
      {s.perm.configuracoes && (
        <section className="rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Modelos de e-mail</h2>
          <p className="text-xs text-text-muted">Texto dos e-mails que levam as guias aos clientes.</p>
          <ModeloEmailForm
            tipo="guia"
            titulo="Uma guia (enviar agora)"
            assunto={modelo("guia")?.assunto ?? modelosPadrao.guia.assunto}
            corpo={modelo("guia")?.corpo ?? modelosPadrao.guia.corpo}
            variaveis={variaveisModelo.guia}
            personalizado={Boolean(modelo("guia"))}
          />
          <ModeloEmailForm
            tipo="guias_agrupadas"
            titulo="Várias guias agrupadas (envio agendado)"
            assunto={modelo("guias_agrupadas")?.assunto ?? modelosPadrao.guias_agrupadas.assunto}
            corpo={modelo("guias_agrupadas")?.corpo ?? modelosPadrao.guias_agrupadas.corpo}
            variaveis={variaveisModelo.guias_agrupadas}
            personalizado={Boolean(modelo("guias_agrupadas"))}
          />
        </section>
      )}
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Departamentos</h2>
        {[...deptos.filter((d) => !d.paiId), ...deptos.filter((d) => d.paiId)].map((d) => (
          <div key={d.id} className={`space-y-3 border-b border-border py-4 ${d.paiId ? "ml-6 border-l-2 pl-4" : ""}`}>
            <DepartamentoLinha depto={{ ...d, gestores: gestores.filter((g) => g.departamentoId === d.id).map((g) => g.usuarioId) }} usuarios={usuarios} pais={deptos.filter((x) => !x.paiId)} />
            <AcoesDepartamento id={d.id} />
          </div>
        ))}
        <div className="pt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">Novo departamento</h3>
          <DepartamentoLinha depto={{ nome: "", responsavelPadraoId: null, horarioEnvioAgendado: "17:00:00" }} usuarios={usuarios} pais={deptos.filter((x) => !x.paiId)} />
        </div>
      </section>
      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Regimes tributários</h2>
        <p className="text-xs text-text-muted">As obrigações padrão de cada regime são marcadas no cadastro da obrigação.</p>
        {regimes.map((r) => (
          <RegimeLinha key={r.id} regime={{ ...r, obrigacoes: Number(r.obrigacoes) }} />
        ))}
        <RegimeLinha regime={{ nome: "", ativo: true }} />
      </section>
    </div>
  );
}
