import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarModelosAtivos, obterModeloProcesso } from "@/data/processos";
import { listarDepartamentos, listarUsuariosAtivos } from "@/data/cadastros";
import { EditorModelo } from "../editor";

export default async function ModeloPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await exigirPermissao((p) => p.processos >= 3);
  const { id } = await params;
  const [m, departamentos, usuarios, modelos] = await Promise.all([obterModeloProcesso(s, Number(id)), listarDepartamentos(s), listarUsuariosAtivos(s), listarModelosAtivos(s)]);
  if (!m) notFound();
  return (
    <div className="space-y-4">
      <Link href="/processos/modelos" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Modelos de processo
      </Link>
      <h1 className="text-lg font-semibold">{m.nome}</h1>
      <EditorModelo
        key={m.updatedAt.toISOString()}
        modelo={{ id: m.id, nome: m.nome, departamentoId: m.departamentoId, descricao: m.descricao, diasPrevistos: m.diasPrevistos, ativo: m.ativo, visivelPortal: m.visivelPortal }}
        passosIniciais={m.passos.map((p) => ({
          chave: `p${p.id}`,
          titulo: p.titulo,
          descricao: p.descricao ?? "",
          diasAposInicio: p.diasAposInicio,
          responsavelId: p.responsavelId,
          pedeAutorizacao: p.pedeAutorizacao,
          emailCliente: p.emailCliente,
          textoEmail: p.textoEmail ?? "",
          opcoes: p.opcoes ?? "",
          condChave: p.condOrdem ? `p${m.passos.find((x) => x.ordem === p.condOrdem)?.id ?? 0}` : null,
          condOpcao: p.condOpcao ?? "",
          subModeloId: p.subModeloId,
        }))}
        modelos={modelos}
        departamentos={departamentos}
        usuarios={usuarios}
      />
    </div>
  );
}
