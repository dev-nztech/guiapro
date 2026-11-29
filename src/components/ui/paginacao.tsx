import Link from "next/link";
import { botaoClasses } from "./button";

/** Paginação por links (funciona sem JavaScript). `base` recebe a página e devolve a URL. */
export function Paginacao({ total, pagina, porPagina, href }: { total: number; pagina: number; porPagina: number; href: (p: number) => string }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between text-sm text-text-muted">
      <span>
        {total} registro(s){paginas > 1 && ` · página ${pagina} de ${paginas}`}
      </span>
      {paginas > 1 && (
        <div className="flex gap-2">
          {pagina > 1 && <Link className={botaoClasses("secondary", "sm")} href={href(pagina - 1)}>Anterior</Link>}
          {pagina < paginas && <Link className={botaoClasses("secondary", "sm")} href={href(pagina + 1)}>Próxima</Link>}
        </div>
      )}
    </nav>
  );
}
