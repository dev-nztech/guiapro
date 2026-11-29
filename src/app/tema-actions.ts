"use server";
import { cookies } from "next/headers";

export async function definirTema(tema: "claro" | "escuro") {
  (await cookies()).set("tema", tema === "escuro" ? "escuro" : "claro", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: false });
}
