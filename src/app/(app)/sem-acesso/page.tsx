import Link from "next/link";
import { Lock } from "lucide-react";
import { botaoClasses } from "@/components/ui/button";

export default async function SemAcessoPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  return (
    <div className="mx-auto mt-12 max-w-md space-y-3 rounded-lg bg-surface p-6 text-center shadow-sm">
      <Lock className="mx-auto size-8 text-text-muted" aria-hidden />
      <h1 className="text-lg font-semibold">Sem acesso</h1>
      <p className="text-sm text-text-muted">{m?.slice(0, 200) || "Seu usuário não tem permissão para esta tela ou ação."} Se precisar, peça ao administrador para ajustar suas permissões em Usuários.</p>
      <Link href="/painel" className={botaoClasses("secondary")}>Voltar ao painel</Link>
    </div>
  );
}
