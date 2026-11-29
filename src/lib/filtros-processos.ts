import type { StatusProcesso } from "@/data/processos";

export const STATUS_PROCESSO: StatusProcesso[] = ["em_andamento", "concluido", "suspenso", "desistencia"];

export function filtrosProcessos(sp: Record<string, string | string[] | undefined>) {
  const um = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const lista = (Array.isArray(sp.status) ? sp.status : sp.status ? [sp.status] : []).filter((x): x is StatusProcesso => STATUS_PROCESSO.includes(x as StatusProcesso));
  return {
    q: um("q")?.trim() || undefined,
    status: lista.length ? lista : (["em_andamento"] as StatusProcesso[]),
    gestorId: Number(um("gestor")) || undefined,
    responsavelId: Number(um("resp")) || undefined,
    modeloId: Number(um("modelo")) || undefined,
    atrasados: um("atrasados") === "1",
    pagina: Number(um("p")) || 1,
  };
}

