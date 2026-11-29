import Link from "next/link";
import { BarChart3, Building2, Mail, Smile, UserCheck, Users } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";

const itens = [
  { href: "/relatorios/insights", titulo: "Insights das entregas", texto: "No prazo, com atraso, vencidas e dispensadas por obrigação e por mês.", Icone: BarChart3 },
  { href: "/relatorios/analistas", titulo: "Performance por analista", texto: "Pontualidade, tempo previsto entregue, passos de processos e atendimento.", Icone: UserCheck },
  { href: "/relatorios/departamentos", titulo: "Performance por departamento", texto: "As mesmas métricas, somadas por departamento.", Icone: Users },
  { href: "/relatorios/responsaveis", titulo: "Responsáveis por departamento", texto: "Quem cuida de cada empresa em cada departamento.", Icone: Building2 },
  { href: "/relatorios/nps", titulo: "Satisfação dos clientes (NPS)", texto: "Nota de recomendação do portal, comentários e avaliação das solicitações.", Icone: Smile },
  { href: "/empresas/relatorio", titulo: "Empresas cadastradas", texto: "Filtros por regime, grupo, responsável, tag e obrigação; exporta CSV.", Icone: Building2 },
  { href: "/api/relatorios/emails", titulo: "E-mails dos contatos (Excel)", texto: "Lista de contatos das empresas ativas para mala direta.", Icone: Mail },
];

export default async function RelatoriosPage() {
  await exigirPermissao((p) => p.relatorios);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Relatórios</h1>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {itens.map(({ href, titulo, texto, Icone }) => (
          <Link key={href} href={href} prefetch={!href.startsWith("/api")} className="space-y-1 rounded-lg bg-surface p-5 shadow-sm hover:shadow-md">
            <Icone className="size-5 text-accent" aria-hidden />
            <div className="font-semibold">{titulo}</div>
            <p className="text-sm text-text-muted">{texto}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
