import Link from "next/link";
import { exigirPermissao } from "@/data/sessao";
import { TemplateForm } from "../forms";

export const metadata = { title: "e-Contínuo: novo template" };

export default async function NovoTemplate() {
  await exigirPermissao((p) => p.configuracoes);
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <Link href="/econtinuo" className="text-sm text-link hover:underline">‹ e-Contínuo</Link>
        <h1 className="text-lg font-semibold">Novo template de documento</h1>
        <p className="text-sm text-text-muted">Abra um PDF do documento e escolha frases que só ele tem (título do relatório, nome do sistema que gera, rótulos fixos). Depois de criar, ligue o template às obrigações. Use "Testar um PDF" na lista para conferir.</p>
      </div>
      <section className="rounded-lg bg-surface p-5 shadow-sm"><TemplateForm /></section>
    </div>
  );
}
