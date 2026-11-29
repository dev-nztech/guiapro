/* eslint-disable @next/next/no-img-element */
// Marca GuiaPro (ícone "G" com ponto verde) e assinatura do fabricante NZ Tech.

export function IconeGuiaPro({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="guiapro-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1A73D9" />
          <stop offset="1" stopColor="#0546A0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#guiapro-g)" />
      <path d="M46 20.5A16.5 16.5 0 1 0 48.5 33H34" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="48.5" cy="46.5" r="5" fill="#5DB31F" />
    </svg>
  );
}

/** Ícone + nome. `sobreEscuro`: textos claros (sidebar). */
export function MarcaGuiaPro({ sobreEscuro = false, compacta = false, tamanho = "md" }: { sobreEscuro?: boolean; compacta?: boolean; tamanho?: "md" | "lg" }) {
  const icone = tamanho === "lg" ? "size-11" : "size-8";
  const texto = tamanho === "lg" ? "text-[26px]" : "text-[19px]";
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="GuiaPro">
      <IconeGuiaPro className={`${icone} shrink-0 drop-shadow-sm`} />
      {!compacta && (
        <span className={`${texto} font-bold leading-none tracking-[-0.03em] ${sobreEscuro ? "text-white" : "text-text"}`} aria-hidden>
          Guia<span className={sobreEscuro ? "text-[#7DB5F5]" : "text-accent"}>Pro</span>
        </span>
      )}
    </span>
  );
}

/** "por NZ Tech" com a logo do fabricante. */
export function AssinaturaNZ({ sobreEscuro = false, className = "" }: { sobreEscuro?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[11px] ${sobreEscuro ? "text-sidebar-muted" : "text-text-muted"} ${className}`}>
      <span>por</span>
      <img src={sobreEscuro ? "/marca/nztech-claro.png" : "/marca/nztech.png"} alt="NZ Tech" className="h-5 w-auto" />
    </span>
  );
}
