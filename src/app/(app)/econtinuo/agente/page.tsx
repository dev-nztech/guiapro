import Link from "next/link";
import { exigirPermissao } from "@/data/sessao";
import { botaoClasses } from "@/components/ui/button";
import { AbasEcontinuo } from "../abas";

export const metadata = { title: "e-Contínuo: instalar agente" };

export default async function Agente() {
  await exigirPermissao((p) => p.configuracoes);
  const Passo = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-on-accent">{n}</span><div className="space-y-1 text-sm">{children}</div></li>
  );
  return (
    <div className="max-w-4xl space-y-4">
      <AbasEcontinuo ativa="/econtinuo/agente" />
      <section className="space-y-4 rounded-lg bg-surface p-5 shadow-sm">
        <p className="text-sm text-text-muted">O agente roda no computador onde o sistema contábil gera os PDFs (ou num servidor de arquivos do escritório). Ele usa o PowerShell que já vem no Windows 10/11: não precisa instalar mais nada nem ser administrador.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/econtinuo/instalar.cmd" download className={botaoClasses("primary")}>Baixar instalar.cmd</a>
          <a href="/econtinuo/iniciar.cmd" download className={botaoClasses("secondary")}>Baixar iniciar.cmd</a>
          <a href="/econtinuo/econtinuo.ps1" download className={botaoClasses("secondary")}>Baixar econtinuo.ps1</a>
          <a href="/econtinuo/econtinuo.json" download className={botaoClasses("secondary")}>Baixar econtinuo.json (modelo)</a>
        </div>
        <ol className="space-y-3">
          <Passo n={1}><p>Crie um token com escopo <strong>escrita</strong> em <Link href="/configuracoes/api" className="text-link hover:underline">Configurações › API</Link>, com o nome do computador.</p></Passo>
          <Passo n={2}><p>Baixe os <strong>quatro arquivos</strong> para a mesma pasta (por exemplo, Downloads) e dê dois cliques no <code>instalar.cmd</code>. Ele copia o agente para <code>%LOCALAPPDATA%\eContinuo</code>, cria <code>C:\eContinuo\Entrada</code> e <code>C:\eContinuo\Documentos</code>, pergunta se o agente deve iniciar junto com o Windows (e cria o atalho sozinho) e abre a configuração. Se o Windows avisar que o arquivo veio da internet, clique em <em>Mais informações › Executar assim mesmo</em>.</p></Passo>
          <Passo n={3}><p>No <code>econtinuo.json</code> que abriu no Bloco de Notas: cole o token, ajuste o endereço do servidor, a <strong>pastaEntrada</strong> (onde o sistema contábil salva os PDFs) e a <strong>pastaCopias</strong> (onde ficam as cópias organizadas). Salve. Nos caminhos, use barra dupla: <code>C:\\Contabil\\Guias</code>.</p></Passo>
          <Passo n={4}><p>Teste: <code>powershell -ExecutionPolicy Bypass -File &quot;%LOCALAPPDATA%\eContinuo\econtinuo.ps1&quot; -Testar</code> (deve aparecer &quot;Conectado&quot;).</p></Passo>
          <Passo n={5}><p>Dê dois cliques em <code>iniciar.cmd</code>, na pasta <code>%LOCALAPPDATA%\eContinuo</code> (o instalador abre essa pasta). A janela fica aberta enquanto o agente trabalha; fechar a janela para o agente. Se escolheu iniciar com o Windows, ele já abre minimizado no próximo login.</p></Passo>
        </ol>
      </section>
      <section className="space-y-2 rounded-lg bg-surface p-5 shadow-sm text-sm">
        <h2 className="font-semibold">O que acontece com cada PDF</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Arquivos gravados há menos de 15 s esperam a próxima rodada (o sistema contábil pode ainda estar gerando).</li>
          <li>O sistema reconhece o template, a empresa (CNPJ/CPF) e a competência, e aplica a configuração do template: baixa na demanda, e-mail ao cliente, criação da demanda se faltar, tratamento de reenvio.</li>
          <li>Se o template faz cópia local, o agente salva o PDF em <code>pastaCopias\[Empresa]\[Departamento]\[Tipo]\[Ano]\[Mês]</code> (ou no caminho configurado).</li>
          <li>O original vai para <code>_processados</code>, <code>_nao_reconhecidos</code> ou <code>_erros</code> dentro da pasta de entrada, por mês. Nada é apagado.</li>
          <li>Tudo fica em <Link href="/econtinuo/documentos" className="text-link hover:underline">Consulta documentos</Link> e no arquivo <code>econtinuo.log</code> do agente.</li>
        </ul>
      </section>
    </div>
  );
}
