import Link from "next/link";

const ABAS = [
  { href: "/econtinuo", rotulo: "Configurar obrigações" },
  { href: "/econtinuo/documentos", rotulo: "Consulta documentos" },
  { href: "/econtinuo/codigos", rotulo: "Códigos de clientes" },
  { href: "/econtinuo/agente", rotulo: "Instalar agente (Windows)" },
];

export function AbasEcontinuo({ ativa }: { ativa: string }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-text-muted">Sistema › e-Contínuo</p>
      <h1 className="text-lg font-semibold">e-Contínuo: o robô de documentos</h1>
      <nav aria-label="e-Contínuo" className="flex flex-wrap gap-1 border-b border-border">
        {ABAS.map((a) => (
          <Link key={a.href} href={a.href} aria-current={a.href === ativa ? "page" : undefined} className={`-mb-px border-b-2 px-3 py-2 text-sm ${a.href === ativa ? "border-accent font-semibold" : "border-transparent text-text-muted hover:text-text"}`}>
            {a.rotulo}
          </Link>
        ))}
      </nav>
    </div>
  );
}
