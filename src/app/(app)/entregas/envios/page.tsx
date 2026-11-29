import Link from "next/link";
import { and, desc, eq, gte, inArray, like, lte, or, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirSessao } from "@/data/sessao";
import { condVisibilidade } from "@/data/demandas";
import { competencia, dataCurta } from "@/lib/formato";
import { inputClasses } from "@/components/ui/field";
import { botaoClasses } from "@/components/ui/button";
import { EnviarAnexoButton } from "../[id]/forms";

export const metadata = { title: "Guias enviadas" };
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const STATUS = { enviado: "Enviada", falhou: "Falhou", na_fila: "Na fila" } as const;

export default async function GuiasEnviadas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigirSessao();
  const sp = await searchParams;
  const st = (sp.st && sp.st in STATUS ? sp.st : "") as keyof typeof STATUS | "";
  const lido = sp.lido === "sim" || sp.lido === "nao" ? sp.lido : "";
  const cond: (SQL | undefined)[] = [eq(t.demandas.escritorioId, s.escritorioId), condVisibilidade(s), st ? eq(t.demandaAnexos.envioStatus, st) : inArray(t.demandaAnexos.envioStatus, ["enviado", "falhou", "na_fila"])];
  const dia = sql`DATE(CONVERT_TZ(COALESCE(${t.demandaAnexos.enviadoEm}, ${t.demandaAnexos.createdAt}), '+00:00', '-03:00'))`;
  const ehData = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined); // valor inválido = sem filtro (não 500)
  const de = ehData(sp.de), ate = ehData(sp.ate);
  if (de) cond.push(sql`${dia} >= ${de}`);
  if (ate) cond.push(sql`${dia} <= ${ate}`);
  if (lido === "sim") cond.push(sql`${t.demandaAnexos.lidoEm} IS NOT NULL`);
  if (lido === "nao") cond.push(and(eq(t.demandaAnexos.envioStatus, "enviado"), sql`${t.demandaAnexos.lidoEm} IS NULL`));
  if (sp.q) cond.push(or(like(t.empresas.razaoSocial, `%${sp.q}%`), like(t.obrigacoes.nome, `%${sp.q}%`)));
  const linhas = await db
    .select({ a: t.demandaAnexos, demandaId: t.demandas.id, empresa: t.empresas.razaoSocial, obrigacao: t.obrigacoes.nome, competencia: t.demandas.competencia, competenciaRef: t.obrigacoes.competenciaRef })
    .from(t.demandaAnexos)
    .innerJoin(t.demandas, eq(t.demandas.id, t.demandaAnexos.demandaId))
    .innerJoin(t.empresas, eq(t.empresas.id, t.demandas.empresaId))
    .innerJoin(t.obrigacoes, eq(t.obrigacoes.id, t.demandas.obrigacaoId))
    .where(and(...cond))
    .orderBy(desc(t.demandaAnexos.id))
    .limit(500);
  const cont = { enviado: 0, falhou: 0, na_fila: 0 } as Record<string, number>;
  linhas.forEach((l) => (cont[l.a.envioStatus] = (cont[l.a.envioStatus] ?? 0) + 1));
  return (
    <div className="space-y-4">
      <div>
        <Link href="/entregas" className="text-sm text-link hover:underline">‹ Lista de entregas</Link>
        <h1 className="text-lg font-semibold">Guias enviadas e falhas de envio</h1>
        <p className="text-sm text-text-muted">{linhas.length} arquivo(s){linhas.length === 500 ? " (os 500 mais recentes)" : ""}: {cont.enviado} enviado(s), {cont.falhou} com falha, {cont.na_fila} na fila.</p>
      </div>
      <form className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-4 shadow-sm">
        <label className="flex flex-col gap-1 text-xs font-semibold">Situação
          <select name="st" defaultValue={st} className={inputClasses}><option value="">Todas</option><option value="enviado">Enviadas</option><option value="falhou">Com falha</option><option value="na_fila">Na fila</option></select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Leitura
          <select name="lido" defaultValue={lido} className={inputClasses}><option value="">Todas</option><option value="sim">Abertas pelo cliente</option><option value="nao">Ainda não abertas</option></select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">De<input type="date" name="de" defaultValue={sp.de} className={inputClasses} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Até<input type="date" name="ate" defaultValue={sp.ate} className={inputClasses} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold">Empresa ou obrigação<input name="q" defaultValue={sp.q} className={inputClasses} /></label>
        <button className={botaoClasses("primary")}>Filtrar</button>
      </form>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted"><tr><th className="px-3 py-2">Guia</th><th className="px-3 py-2">Situação</th><th className="px-3 py-2">Enviada em</th><th className="px-3 py-2">Aberta pelo cliente</th><th className="px-3 py-2" /></tr></thead>
          <tbody>
            {linhas.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-text-muted">Nada com esses filtros.</td></tr>}
            {linhas.map(({ a, ...l }) => (
              <tr key={a.id} className="border-b border-border align-top last:border-0">
                <td className="px-3 py-2">
                  <Link href={`/entregas/${l.demandaId}`} className="font-semibold text-link hover:underline">{l.obrigacao}</Link> <span className="text-xs text-text-muted">{competencia(l.competencia, l.competenciaRef)}</span>
                  <div className="text-xs text-text-muted">{l.empresa} · {a.nomeOriginal}{a.vencimento ? ` · vence ${dataCurta(a.vencimento)}` : ""}</div>
                </td>
                <td className="px-3 py-2 text-xs">
                  <span className={a.envioStatus === "falhou" ? "font-semibold text-danger" : a.envioStatus === "na_fila" ? "text-warning" : "text-success"}>{STATUS[a.envioStatus as keyof typeof STATUS]}</span>
                  {a.envioErro && <div className="text-danger">{a.envioErro}</div>}
                  {a.envioTentativas > 1 && <div className="text-text-muted">{a.envioTentativas} tentativas</div>}
                </td>
                <td className="px-3 py-2 text-xs">{a.enviadoEm ? dataHora.format(a.enviadoEm) : "—"}</td>
                <td className="px-3 py-2 text-xs">{a.lidoEm ? dataHora.format(a.lidoEm) : a.envioStatus === "enviado" ? "não" : "—"}</td>
                <td className="px-3 py-2">{a.envioStatus !== "na_fila" && <EnviarAnexoButton anexoId={a.id} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
