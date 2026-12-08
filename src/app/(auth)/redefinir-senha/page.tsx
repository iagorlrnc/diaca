import type { Metadata } from "next";
import { FormRedefinir } from "@/features/auth/formularios";

export const metadata: Metadata = { title: "Nova senha" };

export default function PaginaRedefinir() {
  return <FormRedefinir />;
}
