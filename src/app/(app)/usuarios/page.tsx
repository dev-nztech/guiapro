import Link from "next/link";
import { Plus } from "lucide-react";
import { exigirPermissao } from "@/data/sessao";
import { listarUsuarios } from "@/data/usuarios";
import { botaoClasses } from "@/components/ui/button";
import { rotulosTipo } from "@/lib/permissoes";
import { TransferirForm } from "./transferir";

const dispensa = { nao: "Não", sim: "Sim", sim_justificativa: "Com justificativa", massa: "Sim, em lote" };
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function UsuariosPage() {
  const s = await exigirPermissao((p) => p.usuarios);
  const usuarios = await listarUsuarios(s);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Usuários</h1>
        <Link href="/usuarios/nova" className={botaoClasses("primary")}><Plus className="size-4" aria-hidden /> Novo usuário</Link>
      </div>
      <div className="overflow-x-auto rounded-lg bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Nome · Login</th>
              <th className="px-4 py-2 font-semibold">Tipo</th>
              <th className="px-4 py-2 font-semibold">Dispensa</th>
              <th className="px-4 py-2 font-semibold">Último acesso</th>
              <th className="px-4 py-2 font-semibold">Situação</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                <td className="px-4 py-2">
                  <Link href={`/usuarios/${u.id}`} className="font-semibold text-link hover:underline">{u.nome}</Link>
                  <div className="text-xs text-text-muted">{u.login}</div>
                </td>
                <td className="px-4 py-2">{u.papel === "admin" ? "Administrador" : rotulosTipo[u.tipo]}</td>
                <td className="px-4 py-2">{dispensa[u.podeDispensar]}</td>
                <td className="px-4 py-2 text-xs">{u.ultimoAcesso ? `${dataHora.format(u.ultimoAcesso)} [${u.ultimoIp ?? "—"}]` : "Nunca"}</td>
                <td className="px-4 py-2">{u.ativo ? "Ativo" : <span className="text-text-muted">Inativo</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TransferirForm usuarios={usuarios.filter((u) => u.ativo).map((u) => ({ id: u.id, nome: u.nome }))} />
    </div>
  );
}
