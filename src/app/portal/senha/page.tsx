import { exigirSessaoPortal } from "@/data/portal";
import { SenhaPortalForm } from "./form";

export default async function SenhaPortal() {
  await exigirSessaoPortal();
  return (
    <div className="max-w-sm space-y-4">
      <h1 className="text-lg font-semibold">Trocar senha</h1>
      <SenhaPortalForm />
    </div>
  );
}
