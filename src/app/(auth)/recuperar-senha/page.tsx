import type { Metadata } from "next";
import { FormRecuperar } from "@/features/auth/formularios";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function PaginaRecuperar() {
  return <FormRecuperar />;
}
