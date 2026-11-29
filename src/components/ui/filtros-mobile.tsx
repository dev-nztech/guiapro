"use client";
import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

/**
 * Botão "Filtros" que só aparece no celular. Abre/fecha os campos marcados com
 * `data-filtro-extra` dentro do <form data-filtros="fechado|aberto"> (a regra de CSS está
 * no globals.css). No computador todos os filtros ficam sempre à vista.
 */
export function BotaoFiltrosMobile({ ativos = 0, inicialAberto = false }: { ativos?: number; inicialAberto?: boolean }) {
  const [aberto, setAberto] = useState(inicialAberto);
  return (
    <button
      type="button"
      aria-expanded={aberto}
      onClick={(e) => {
        const novo = !aberto;
        setAberto(novo);
        e.currentTarget.closest("form")?.setAttribute("data-filtros", novo ? "aberto" : "fechado");
      }}
      className="inline-flex h-10 items-center gap-2 rounded-md border border-border-input bg-surface px-3 text-sm font-semibold text-text md:hidden"
    >
      <SlidersHorizontal className="size-4" aria-hidden />
      Filtros{ativos > 0 && <span className="rounded-full bg-accent px-1.5 text-xs text-on-accent">{ativos}</span>}
      <ChevronDown className={`size-4 transition-transform ${aberto ? "rotate-180" : ""}`} aria-hidden />
    </button>
  );
}
