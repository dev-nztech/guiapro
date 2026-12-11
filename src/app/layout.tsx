import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { Confirmacao } from "@/components/ui/confirmacao";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "GuiaPro", template: "%s · GuiaPro" },
  description: "GuiaPro: gestão de obrigações, guias e entregas do escritório contábil. Por NZ Tech.",
  applicationName: "GuiaPro",
  // celular: "Adicionar à tela de início" abre como app; CNPJ/valores não viram link de telefone no iPhone
  appleWebApp: { capable: true, title: "GuiaPro", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
};

// zoom continua liberado (acessibilidade); o zoom automático do iOS nos campos é evitado no CSS (fonte 16px)
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0658AF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1B33" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const tema = (await cookies()).get("tema")?.value === "escuro" ? "escuro" : "claro";
  return (
    <html lang="pt-BR" data-tema={tema}>
      <body className={`${inter.className} min-h-dvh bg-bg text-text antialiased`}>
        {children}
        <Confirmacao />
      </body>
    </html>
  );
}
