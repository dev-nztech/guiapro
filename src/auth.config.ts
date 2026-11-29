// Config sem dependências de Node: usada pelo middleware (edge) e pelo auth.ts.
import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 10 }, // 10 h, um expediente
  trustHost: true,
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const caminho = request.nextUrl.pathname;
      // /portal tem login próprio (contatos das empresas), separado do login do escritório;
      // /api/v1 autentica por token (Authorization: Bearer) dentro de cada rota
      if (caminho.startsWith("/api/v1/") || caminho === "/api/saude" || caminho.startsWith("/g/") || caminho.startsWith("/api/logo/") || caminho.startsWith("/envio-processo/")) return true;
      if (caminho.startsWith("/login") || caminho.startsWith("/portal") || caminho.startsWith("/api/portal") || caminho.startsWith("/envio")) return true;
      return !!auth?.user;
    },
    jwt({ token, user }) {
      if (user) {
        const u = user as unknown as Record<string, unknown>;
        token.uid = Number(u.id);
        token.escritorioId = u.escritorioId;
        token.papel = u.papel;
        token.podeDispensar = u.podeDispensar;
      }
      return token;
    },
    session({ session, token }) {
      const s = session.user as unknown as Record<string, unknown>;
      s.id = String(token.uid);
      s.escritorioId = token.escritorioId;
      s.papel = token.papel;
      s.podeDispensar = token.podeDispensar;
      return session;
    },
  },
} satisfies NextAuthConfig;
