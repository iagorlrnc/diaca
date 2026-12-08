"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

export type TabelaRealtime = "solicitacoes" | "cancelamentos" | "atendimentos" | "eventos" | "agenda_itens";

/** Assina mudanças nas tabelas e chama `aoMudar` (com debounce de 400 ms). */
export function useRealtime(tabelas: TabelaRealtime[], aoMudar: () => void) {
  const ref = useRef(aoMudar);
  useEffect(() => {
    ref.current = aoMudar;
  });
  const chave = tabelas.join(",");
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const disparar = () => {
      clearTimeout(timer);
      timer = setTimeout(() => ref.current(), 400);
    };
    const canal = supabase.channel(`rt-${chave}-${Math.random().toString(36).slice(2)}`);
    for (const t of chave.split(",")) {
      canal.on("postgres_changes", { event: "*", schema: "public", table: t }, disparar);
    }
    canal.subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(canal);
    };
  }, [chave]);
}

/** Recarrega os Server Components da página quando os dados mudam (sem recarregar a página). */
export function AtualizarAoMudar({ tabelas }: { tabelas: TabelaRealtime[] }) {
  const router = useRouter();
  const qc = useQueryClient();
  useRealtime(tabelas, () => {
    router.refresh();
    void qc.invalidateQueries();
  });
  return null;
}
