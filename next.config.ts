import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// CSP: só recursos do próprio servidor. 'unsafe-inline' em script/style é exigido pelo
// Next sem nonce (scripts de hidratação inline); o que realmente barra XSS aqui é o React
// escapar tudo + nenhum dangerouslySetInnerHTML no código. 'unsafe-eval' e ws: só no dev.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "frame-src 'self'",
  // dev: a própria app pode se abrir em iframe (testes de layout mobile); produção: ninguém
  `frame-ancestors ${dev ? "'self'" : "'none'"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const cabecalhos = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: dev ? "SAMEORIGIN" : "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HSTS só em produção (HTTPS no proxy). Em http://localhost o navegador ignora.
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

// Arquivos enviados por clientes/usuários: mesmo que um arquivo malicioso passe, o
// navegador o trata como documento isolado (sem script, sem acesso à sessão).
// (O PDF de /api/leitor-guias abre inline no visualizador, por isso fica fora da lista.)
const downloads = [
  { key: "Content-Security-Policy", value: "default-src 'none'; sandbox" },
  { key: "Cache-Control", value: "private, no-store" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false, // não anuncia "X-Powered-By: Next.js"
  experimental: {
    // guias de até 30 MB nas Server Actions
    serverActions: { bodySizeLimit: "31mb" },
  },
  serverExternalPackages: ["mysql2", "bcryptjs"],
  async headers() {
    return [
      { source: "/:path*", headers: cabecalhos },
      ...["anexos", "empresa-arquivos", "doc-arquivos", "processo-anexos", "solicitacao-anexos", "portal/documentos", "backup", "export", "relatorios", "certificados"].map((p) => ({
        source: `/api/${p}/:path*`,
        headers: downloads,
      })),
    ];
  },
};

export default nextConfig;
