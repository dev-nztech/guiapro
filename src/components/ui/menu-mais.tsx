"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { botaoClasses } from "./button";

/**
 * Menu "Mais" (details/summary): no celular junta as ações secundárias do cabeçalho de uma tela
 * num botão só. Funciona sem JavaScript; com JS fecha ao tocar fora, com Esc e ao escolher um item.
 */
export function MenuMais({ rotulo = "Mais", children, className = "" }: { rotulo?: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fora = (e: PointerEvent) => { if (el.open && !el.contains(e.target as Node)) el.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && el.open) { el.open = false; el.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, []);
  return (
    <details ref={ref} className={`relative ${className}`}>
      <summary className={`${botaoClasses("secondary")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <MoreHorizontal className="size-4" aria-hidden /> {rotulo}
      </summary>
      <div
        className="absolute right-0 z-30 mt-2 flex w-64 max-w-[calc(100vw-2rem)] flex-col rounded-lg border border-border bg-surface p-1 shadow-lg [&>*]:flex [&>*]:min-h-11 [&>*]:items-center [&>*]:gap-2.5 [&>*]:rounded-md [&>*]:px-3 [&>*]:text-sm [&>*]:text-text [&>*:hover]:bg-surface-hover"
        onClick={(e) => { if ((e.target as HTMLElement).closest("a")) ref.current?.removeAttribute("open"); }}
      >
        {children}
      </div>
    </details>
  );
}
