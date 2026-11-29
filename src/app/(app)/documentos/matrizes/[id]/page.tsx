import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos } from "@/data/cadastros";
import { listarEmpresasAtivas } from "@/data/processos";
import { obterMatriz } from "@/data/documentos";
import { EditorMatriz } from "../editor";

export default async function MatrizPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const { id } = await params;
  const [m, empresas, departamentos] = await Promise.all([obterMatriz(s, Number(id)), listarEmpresasAtivas(s), listarDepartamentos(s)]);
  if (!m) notFound();
  return (
    <div className="space-y-4">
      <Link href="/documentos/matrizes" className="inline-flex items-center gap-1 text-sm text-link hover:underline"><ArrowLeft className="size-4" aria-hidden /> Matrizes</Link>
      <h1 className="text-lg font-semibold">{m.nome}</h1>
      <EditorMatriz
        key={m.updatedAt.toISOString()}
        matriz={{ id: m.id, nome: m.nome, frequencia: m.frequencia, diaVencimento: m.diaVencimento, lembrarDiasAntes: m.lembrarDiasAntes, departamentoId: m.departamentoId, ativo: m.ativo }}
        itensIniciais={m.itens.map((i) => ({ chave: `i${i.id}`, id: i.id, nome: i.nome, descricao: i.descricao ?? "" }))}
        empresaIds={m.empresaIds}
        empresas={empresas}
        departamentos={departamentos}
      />
    </div>
  );
}
