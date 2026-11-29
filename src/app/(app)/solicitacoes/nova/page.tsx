import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { listarEmpresasAtivas } from "@/data/processos";
import { NovaSolicitacaoForm } from "./form";

export default async function NovaSolicitacaoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const s = await exigirPermissao((p) => p.solicitacoes >= 1);
  const { empresa } = await searchParams;
  const [empresas, deptos, usuarios] = await Promise.all([listarEmpresasAtivas(s), listarDepartamentos(s), listarUsuariosAtivos(s)]);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/solicitacoes" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Solicitações
      </Link>
      <h1 className="text-lg font-semibold">Nova solicitação</h1>
      <NovaSolicitacaoForm empresas={empresas} departamentos={deptos} usuarios={usuarios} empresaInicial={Number(empresa) || undefined} />
    </div>
  );
}
