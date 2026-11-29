import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  // Fora do middleware (sem checar sessão): arquivos do Next, ícones, logotipos e o manifesto do app.
  // Antes o manifesto e os ícones passavam pela autenticação e, sem login, viravam a página de login inteira
  // (renderizada a cada visita à tela de login).
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icone-\\d+\\.png|marca/).*)"],
};
