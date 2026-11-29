"use server";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export type EstadoLogin = { erro?: string; pedirCodigo?: boolean } | null;

const mensagens: Record<string, EstadoLogin> = {
  codigo_2fa: { erro: "Digite o código de 6 dígitos do seu aplicativo autenticador.", pedirCodigo: true },
  codigo_invalido: { erro: "Código de verificação incorreto ou vencido. Tente o código atual.", pedirCodigo: true },
  bloqueado: { erro: "Muitas tentativas erradas. Por segurança, o acesso foi bloqueado por 15 minutos." },
  fora_do_horario: { erro: "Seu usuário não tem acesso neste dia ou horário. Fale com o administrador." },
};

export async function entrar(_prev: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  try {
    await signIn("credentials", {
      email: form.get("email"),
      password: form.get("password"),
      codigo: form.get("codigo") ?? "",
      redirectTo: "/entregas",
    });
    return null;
  } catch (e) {
    if (e instanceof AuthError) {
      const code = (e as AuthError & { code?: string }).code ?? "";
      return mensagens[code] ?? { erro: "Login ou senha incorretos.", pedirCodigo: Boolean(form.get("codigo")) };
    }
    throw e; // o redirect do login bem-sucedido passa por aqui
  }
}
