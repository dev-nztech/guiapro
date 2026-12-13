import { integracoesMicrosoft } from "@/data/login-microsoft";
import { MENSAGENS_MICROSOFT } from "@/lib/login-microsoft";
import { LoginForm } from "./form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string; error?: string }> }) {
  const sp = await searchParams;
  // ?erro= vem da nossa recusa (signIn em src/auth.ts); ?error= vem do próprio Auth.js (falha na volta da Microsoft)
  const codigo = sp.erro ?? (sp.error && sp.error !== "CredentialsSignin" ? "falha" : undefined);
  const erroExterno = codigo ? (MENSAGENS_MICROSOFT[codigo as keyof typeof MENSAGENS_MICROSOFT] ?? MENSAGENS_MICROSOFT.falha) : undefined;
  // um botão por escritório com o Microsoft 365 ligado; o nome do escritório só aparece se houver mais de um
  const ligadas = await integracoesMicrosoft();
  const microsoft = ligadas.map((i) => ({ id: i.escritorioId, rotulo: ligadas.length > 1 ? `Entrar com Microsoft · ${i.escritorio}` : "Entrar com Microsoft" }));
  return <LoginForm microsoft={microsoft} erroExterno={erroExterno} />;
}
