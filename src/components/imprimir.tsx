"use client";
import { Printer } from "lucide-react";
import { botaoClasses } from "@/components/ui/button";

export function BotaoImprimir({ rotulo = "Imprimir / salvar em PDF" }: { rotulo?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={botaoClasses("primary", "md", "print:hidden")}>
      <Printer className="size-4" aria-hidden /> {rotulo}
    </button>
  );
}
