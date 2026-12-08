import type { Metadata } from "next";
import { FormLogin } from "@/features/auth/formularios";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin({ searchParams }: { searchParams: Promise<{ voltar?: string; erro?: string }> }) {
  const { voltar, erro } = await searchParams;
  return <FormLogin voltar={voltar} erro={erro} />;
}
