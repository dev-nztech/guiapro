"use client";
import { useTransition } from "react";
import { Moon, Sun } from "lucide-react";
import { definirTema } from "@/app/tema-actions";

/** Alterna claro/escuro na hora (atributo no <html>) e grava a escolha em cookie. */
export function TemaBotao({ atual }: { atual: "claro" | "escuro" }) {
  const [, iniciar] = useTransition();
  return (
    <button
      type="button"
      className="grid size-9 place-items-center rounded-lg text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
      aria-label={atual === "escuro" ? "Usar tema claro" : "Usar tema escuro"}
      title={atual === "escuro" ? "Tema claro" : "Tema escuro"}
      onClick={() => {
        const novo = document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro";
        document.documentElement.dataset.tema = novo;
        iniciar(() => definirTema(novo));
      }}
    >
      {atual === "escuro" ? <Sun className="size-[18px]" aria-hidden /> : <Moon className="size-[18px]" aria-hidden />}
      <span className="sr-only">Trocar tema</span>
    </button>
  );
}
