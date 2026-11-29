import { redirect } from "next/navigation";
import { sessaoPortal } from "@/data/portal";
import { LoginPortalForm } from "./form";
import { IconeGuiaPro } from "@/components/marca";

export default async function LoginPortalPage() {
  if (await sessaoPortal()) redirect("/portal");
  return (
    <div className="mx-auto mt-10 max-w-sm space-y-5 rounded-xl bg-surface p-8 shadow-md md:mt-20">
      <IconeGuiaPro className="size-11" />
      <h1 className="text-[22px] font-bold tracking-[-0.02em]">Portal do cliente</h1>
      <p className="text-sm text-text-muted">Acesse as guias enviadas pelo escritório e acompanhe suas solicitações.</p>
      <LoginPortalForm />
      <p className="text-xs text-text-muted">Não tem senha ou esqueceu? Peça ao seu contato no escritório.</p>
    </div>
  );
}
