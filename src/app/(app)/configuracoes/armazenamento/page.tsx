import Link from "next/link";
import { Database, FolderArchive } from "lucide-react";
import { verificarInstalacao } from "@/data/instalacao";
import { exigirPermissao } from "@/data/sessao";
import { caminhosReferenciados, listarArquivosDisco, usoBanco } from "@/lib/backup";
import { botaoClasses } from "@/components/ui/button";
import { MoverOrfaos } from "./forms";

export const metadata = { title: "Armazenamento e backup" };

const tamanho = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : b >= 1024 ** 2 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

export default async function ArmazenamentoPage() {
  const s = await exigirPermissao((p) => p.configuracoes);
  // tudo nesta tela (números, backup, órfãos) é da instalação inteira, não só do escritório
  const { msg } = await verificarInstalacao(s);
  if (msg)
    return (
      <div className="max-w-5xl space-y-4">
        <div>
          <Link href="/configuracoes" className="text-sm text-link hover:underline">‹ Configurações</Link>
          <h1 className="text-lg font-semibold">Armazenamento e backup</h1>
        </div>
        <p className="rounded-lg bg-surface p-5 text-sm text-text-muted shadow-sm">{msg}</p>
      </div>
    );
  let erroDisco: string | null = null;
  const [disco, refs, banco] = await Promise.all([
    listarArquivosDisco().catch((e) => { erroDisco = (e as Error).message; return []; }),
    caminhosReferenciados(),
    usoBanco(),
  ]);
  const vivos = disco.filter((a) => !a.rel.startsWith("_orfaos/"));
  const orfaos = vivos.filter((a) => !refs.has(a.rel));
  const naLixeira = disco.filter((a) => a.rel.startsWith("_orfaos/"));
  const soma = (xs: { bytes: number }[]) => xs.reduce((s, x) => s + x.bytes, 0);
  const faltando = [...refs].filter((r) => !disco.some((a) => a.rel === r)).length;
  const porMes = new Map<string, { n: number; bytes: number }>();
  for (const a of vivos) {
    const chave = /^\d{4}\/\d{2}\//.test(a.rel) ? a.rel.slice(0, 7) : "outros";
    const x = porMes.get(chave) ?? { n: 0, bytes: 0 };
    x.n++; x.bytes += a.bytes;
    porMes.set(chave, x);
  }
  const totalBanco = soma(banco);

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <Link href="/configuracoes" className="text-sm text-link hover:underline">‹ Configurações</Link>
        <h1 className="text-lg font-semibold">Armazenamento e backup</h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-surface p-4 shadow-sm"><div className="text-xs text-text-muted">Arquivos</div><div className="text-2xl font-semibold">{tamanho(soma(vivos))}</div><div className="text-xs text-text-muted">{vivos.length} arquivo(s)</div></div>
        <div className="rounded-lg bg-surface p-4 shadow-sm"><div className="text-xs text-text-muted">Banco de dados</div><div className="text-2xl font-semibold">{tamanho(totalBanco)}</div><div className="text-xs text-text-muted">{banco.length} tabelas</div></div>
        <div className="rounded-lg bg-surface p-4 shadow-sm"><div className="text-xs text-text-muted">Órfãos (sem uso)</div><div className="text-2xl font-semibold">{orfaos.length}</div><div className="text-xs text-text-muted">{tamanho(soma(orfaos))}</div></div>
        <div className="rounded-lg bg-surface p-4 shadow-sm"><div className="text-xs text-text-muted">Citados mas sumidos do disco</div><div className={`text-2xl font-semibold ${faltando ? "text-danger" : ""}`}>{faltando}</div></div>
      </div>
      {erroDisco && <p className="text-sm text-danger">Não consegui ler a pasta de arquivos: {erroDisco}</p>}

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Backup manual</h2>
        <p className="text-sm text-text-muted">Baixe e guarde fora deste computador. Para restaurar o banco: <code className="font-mono">mysql -u usuário -p prazos_entregas &lt; arquivo.sql</code>; os arquivos voltam descompactando o ZIP na pasta FILES_DIR. Em produção (Docker), o backup automático diário entra junto com as rotinas agendadas.</p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/backup/banco" className={botaoClasses("primary")}><Database className="size-4" aria-hidden /> Baixar banco (.sql)</a>
          <a href="/api/backup/arquivos" className={botaoClasses("secondary")}><FolderArchive className="size-4" aria-hidden /> Baixar arquivos (.zip)</a>
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-sm font-semibold">Arquivos órfãos</h2>
        <p className="text-sm text-text-muted">Arquivos na pasta que nenhum registro usa (por exemplo, de testes apagados direto no banco). Mover não apaga: eles vão para a subpasta _orfaos, que fica fora do backup de arquivos do dia a dia{naLixeira.length ? ` (lá já há ${naLixeira.length}, ${tamanho(soma(naLixeira))})` : ""}.</p>
        <MoverOrfaos n={orfaos.length} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold">Arquivos por mês de envio</h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-sm">
              <tbody>
                {[...porMes.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([m, x]) => (
                  <tr key={m} className="border-b border-border last:border-0"><td className="py-1">{m === "outros" ? "Outros" : `${m.slice(5)}/${m.slice(0, 4)}`}</td><td className="py-1 text-right tabular-nums">{x.n}</td><td className="py-1 text-right tabular-nums">{tamanho(x.bytes)}</td></tr>
                ))}
                {porMes.size === 0 && <tr><td className="py-2 text-text-muted">Nenhum arquivo.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="rounded-lg bg-surface p-5 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold">Maiores tabelas</h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-sm">
              <tbody>
                {banco.slice(0, 12).map((x) => (
                  <tr key={x.tabela} className="border-b border-border last:border-0"><td className="py-1 font-mono text-xs">{x.tabela}</td><td className="py-1 text-right tabular-nums">~{x.linhas} linhas</td><td className="py-1 text-right tabular-nums">{tamanho(x.bytes)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
