"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { enviarMeuPlanejamento, salvarPainel } from "./actions";

const ROTULOS: Record<string, string> = {
  atrasadas: "Atrasadas", venceHoje: "Vencem hoje", tecnicoVencido: "Prazo técnico vencido", proximos7: "Próximos 7 dias",
  entreguesMes: "Entregues no mês", dispensadasMes: "Dispensadas no mês", pessoais: "Meus passos, solicitações e certificados", tabelas: "Tabelas por responsável e departamento",
};

export function Personalizar({ ocultar, planejamentoEmail }: { ocultar: string[]; planejamentoEmail: boolean }) {
  const [estado, acao, pend] = useActionState(salvarPainel, null);
  return (
    <form action={acao} className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {Object.entries(ROTULOS).map(([k, r]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name="mostrar" value={k} defaultChecked={!ocultar.includes(k)} /> {r}</label>)}
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" name="planejamentoEmail" defaultChecked={planejamentoEmail} /> Receber meu planejamento semanal por e-mail toda segunda de manhã</label>
      <p className="text-xs text-text-muted">Para ter cartões próprios, salve filtros na Lista de entregas e marque "mostrar no painel".</p>
      <div className="flex items-center gap-2">
        <Button type="submit" variante="primary" tamanho="sm" carregando={pend}>Salvar</Button>
        {estado?.msg && <span role="status" className="text-xs text-success">{estado.msg}</span>}
      </div>
    </form>
  );
}

export function EnviarPlanejamento() {
  const [estado, acao, pend] = useActionState(enviarMeuPlanejamento, null);
  return (
    <form action={acao} className="flex items-center gap-2 print:hidden">
      <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Enviar o meu para o meu e-mail</Button>
      {estado?.msg && <span role={estado.ok ? "status" : "alert"} className={`text-xs ${estado.ok ? "text-success" : "text-danger"}`}>{estado.msg}</span>}
    </form>
  );
}
