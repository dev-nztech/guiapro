import type { ComponentProps, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export const inputClasses =
  "h-9.5 w-full rounded-md border border-border-input bg-surface px-3 text-sm text-text shadow-[0_1px_2px_rgba(15,23,42,.04)] placeholder:text-text-muted/80 hover:border-text-muted disabled:cursor-not-allowed disabled:opacity-50 file:mr-3 file:h-full file:cursor-pointer file:border-0 file:border-r file:border-border file:bg-surface-alt file:px-3 file:text-sm file:font-semibold file:text-text";

export function Field({ label, htmlFor, dica, erro, children }: { label: string; htmlFor: string; dica?: ReactNode; erro?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-text">{label}</label>
      {children}
      {dica && !erro && <p className="text-xs text-text-muted">{dica}</p>}
      {erro && <p id={`${htmlFor}-erro`} className="text-xs text-danger">{erro}</p>}
    </div>
  );
}

/**
 * Coluna de botão alinhada com os campos de um grid: um rótulo invisível ocupa a mesma
 * altura do rótulo dos campos, então o botão fica na linha dos inputs (use com items-start).
 */
export function AcaoAlinhada({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <span aria-hidden className="invisible hidden text-xs font-semibold md:block">.</span>
      {children}
    </div>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={`${inputClasses} ${props.className ?? ""}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputClasses} ${props.className ?? ""}`} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputClasses} h-auto min-h-20 py-2 ${props.className ?? ""}`} />;
}
