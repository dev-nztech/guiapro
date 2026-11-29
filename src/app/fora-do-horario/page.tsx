import { Clock } from "lucide-react";
import { signOut } from "@/auth";

export const metadata = { title: "Fora do horário de acesso" };

export default function ForaDoHorario() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-4">
      <div className="max-w-md space-y-3 rounded-lg bg-surface p-6 text-center shadow-sm">
        <Clock className="mx-auto size-8 text-text-muted" aria-hidden />
        <h1 className="text-lg font-semibold">Fora do seu horário de acesso</h1>
        <p className="text-sm text-text-muted">Seu usuário só pode usar o sistema nos dias e horários definidos pelo administrador. Se precisar de acesso agora, fale com ele.</p>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
        >
          <button className="text-sm text-link hover:underline">Sair</button>
        </form>
      </div>
    </main>
  );
}
