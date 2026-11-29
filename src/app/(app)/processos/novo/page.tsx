import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao, hojeIso } from "@/data/sessao";
import { listarEmpresasAtivas, listarModelos } from "@/data/processos";
import { listarUsuariosAtivos } from "@/data/cadastros";
import { NovoProcessoForm } from "./form";

export default async function NovoProcessoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const s = await exigirPermissao((p) => p.processos >= 2);
  const { empresa } = await searchParams;
  const [empresas, modelos, usuarios] = await Promise.all([listarEmpresasAtivas(s), listarModelos(s, true), listarUsuariosAtivos(s)]);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/processos" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Gestão de processos
      </Link>
      <h1 className="text-lg font-semibold">Novo processo</h1>
      <NovoProcessoForm
        empresas={empresas}
        modelos={modelos.map((m) => ({ id: m.id, nome: m.nome, dias: m.diasPrevistos, passos: Number(m.passos) }))}
        usuarios={usuarios}
        hoje={hojeIso()}
        meuId={s.userId}
        empresaInicial={Number(empresa) || undefined}
      />
    </div>
  );
}
