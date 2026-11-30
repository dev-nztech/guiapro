import Link from "next/link";
import { exigirPermissao } from "@/data/sessao";
import { categoriasTemplates } from "@/lib/robo-documentos";
import { TemplateForm } from "../forms";

export const metadata = { title: "e-Contínuo: novo template" };

export default async function NovoTemplate() {
  const s = await exigirPermissao((p) => p.configuracoes);
  const categorias = await categoriasTemplates(s.escritorioId);
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <Link href="/econtinuo" className="text-sm text-link hover:underline">‹ e-Contínuo</Link>
        <h1 className="text-lg font-semibold">Novo template de documento</h1>
        <p className="text-sm text-text-muted">Use &quot;Aprender com PDF&quot; com alguns exemplos do documento (de clientes diferentes) ou escreva à mão frases que só ele tem: título, nome de quem emite, rótulos fixos. Depois de criar, ligue o template às obrigações e diga como identificar o cliente. Use &quot;Testar um PDF&quot; na lista para conferir.</p>
      </div>
      <section className="rounded-lg bg-surface p-5 shadow-sm"><TemplateForm categorias={categorias} /></section>
    </div>
  );
}
