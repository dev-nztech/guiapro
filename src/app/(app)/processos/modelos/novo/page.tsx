import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { EditorModelo } from "../editor";
import { listarModelosAtivos } from "@/data/processos";

export default async function NovoModeloPage() {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const [departamentos, usuarios, modelos] = await Promise.all([listarDepartamentos(s), listarUsuariosAtivos(s), listarModelosAtivos(s)]);
  return (
    <div className="space-y-4">
      <Link href="/processos/modelos" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Modelos de processo
      </Link>
      <h1 className="text-lg font-semibold">Novo modelo de processo</h1>
      <EditorModelo passosIniciais={[]} departamentos={departamentos} usuarios={usuarios} modelos={modelos} />
    </div>
  );
}
