import type { ButtonHTMLAttributes } from "react";

type Variante = "primary" | "secondary" | "success" | "danger" | "ghost";
type Tamanho = "sm" | "md" | "lg";

const variantes: Record<Variante, string> = {
  primary: "bg-accent text-on-accent shadow-[0_1px_2px_rgba(6,88,175,.35),inset_0_1px_0_rgba(255,255,255,.12)] hover:bg-accent-hover",
  secondary: "bg-surface text-text shadow-[0_0_0_1px_var(--color-border-input),0_1px_2px_rgba(15,23,42,.06)] hover:bg-surface-hover",
  success: "bg-success text-on-success shadow-[0_1px_2px_rgba(15,23,42,.2)] hover:brightness-95",
  danger: "bg-danger text-on-danger shadow-[0_1px_2px_rgba(15,23,42,.2)] hover:brightness-95",
  ghost: "bg-transparent text-text-muted hover:bg-surface-hover hover:text-text",
};
const tamanhos: Record<Tamanho, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 [&_svg]:size-3.5",
  md: "h-9.5 px-4 text-sm gap-2 [&_svg]:size-4",
  lg: "h-11 px-5 text-base gap-2 [&_svg]:size-5",
};

export function botaoClasses(v: Variante = "primary", t: Tamanho = "md", extra = "") {
  return `inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md font-semibold tracking-[-0.005em] transition-[background-color,box-shadow,transform,filter] duration-150 active:translate-y-px focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/30 disabled:pointer-events-none disabled:opacity-50 ${variantes[v]} ${tamanhos[t]} ${extra}`;
}

export function Button({
  variante = "primary",
  tamanho = "md",
  carregando = false,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamanho?: Tamanho; carregando?: boolean }) {
  return (
    <button
      {...rest}
      aria-busy={carregando || undefined}
      disabled={rest.disabled || carregando}
      className={botaoClasses(variante, tamanho, className)}
    >
      {carregando && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}
