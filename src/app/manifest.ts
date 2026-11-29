import type { MetadataRoute } from "next";

/** Portal do cliente instalável no celular (PWA): "Adicionar à tela inicial". */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GuiaPro · Portal do cliente",
    short_name: "GuiaPro",
    description: "Guias, documentos, solicitações e calendário do seu escritório contábil.",
    start_url: "/portal",
    scope: "/portal",
    display: "standalone",
    background_color: "#F4F6FA",
    theme_color: "#0658AF",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
