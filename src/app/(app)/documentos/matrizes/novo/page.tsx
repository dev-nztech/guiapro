import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos } from "@/data/cadastros";
import { listarEmpresasAtivas } from "@/data/processos";
import { EditorMatriz } from "../editor";

export default async function NovaMatrizPage() {
  const s = await exigirPermissao((p) => p.documentos >= 2);
  const [empresas, departamentos] = await Promise.all([listarEmpresasAtivas(s), listarDepartamentos(s)]);
  return (
    <div className="space-y-4">
      <Link href="/documentos/matrizes" className="inline-flex items-center gap-1 text-sm text-link hover:underline"><ArrowLeft className="size-4" aria-hidden /> Matrizes</Link>
      <h1 className="text-lg font-semibold">Nova matriz de documentos</h1>
      <EditorMatriz itensIniciais={[]} empresaIds={[]} empresas={empresas} departamentos={departamentos} />
    </div>
  );
}
