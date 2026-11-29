"use client";
import { Button } from "@/components/ui/button";

export default function Erro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-12 max-w-md space-y-3 rounded-lg bg-surface p-6 text-center shadow-sm">
      <h1 className="text-lg font-semibold">Algo deu errado</h1>
      <p className="text-sm text-text-muted">Não foi possível concluir esta operação. Tente de novo; se continuar, avise o suporte com o horário do erro.</p>
      <Button variante="secondary" onClick={reset}>Tentar de novo</Button>
    </div>
  );
}
