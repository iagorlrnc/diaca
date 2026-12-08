"use client";
import { createContext, useContext } from "react";
import { pode as podeFn, type Acao } from "@/lib/permissoes";
import type { AppRole } from "@/lib/supabase/database.types";

type SessaoCliente = { id: string; nome: string; papel: AppRole; exercicio: number };
const Ctx = createContext<SessaoCliente | null>(null);

export function SessaoProvider({ valor, children }: { valor: SessaoCliente; children: React.ReactNode }) {
  return <Ctx value={valor}>{children}</Ctx>;
}

export function useSessao() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSessao fora do SessaoProvider");
  return { ...s, pode: (acao: Acao) => podeFn(s.papel, acao) };
}
