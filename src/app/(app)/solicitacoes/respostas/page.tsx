import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarRespostasPadrao } from "@/data/solicitacoes";
import { RespostaForm } from "./form";

export default async function RespostasPage() {
  const s = await exigirPermissao((p) => p.solicitacoes >= 2);
  const respostas = await listarRespostasPadrao(s);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/solicitacoes" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Solicitações
      </Link>
      <h1 className="text-lg font-semibold">Respostas padrão</h1>
      <p className="text-sm text-text-muted">Textos prontos para inserir nas respostas: pedido de documentos, prazos, orientações frequentes.</p>
      {respostas.map((r) => <RespostaForm key={r.id} resposta={r} />)}
      <RespostaForm />
    </div>
  );
}
