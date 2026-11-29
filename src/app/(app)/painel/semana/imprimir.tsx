"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Imprimir() {
  return (
    <Button variante="secondary" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" aria-hidden /> Imprimir / PDF
    </Button>
  );
}
