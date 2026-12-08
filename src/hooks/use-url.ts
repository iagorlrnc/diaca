"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";

/** Filtros, ordenação e paginação na URL (link compartilhável). */
export function useParametrosUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pendente, iniciar] = useTransition();

  const definir = useCallback(
    (valores: Record<string, string | number | null | undefined>, opcoes: { manterPagina?: boolean } = {}) => {
      const p = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(valores)) {
        if (v === null || v === undefined || v === "" || v === "todos") p.delete(k);
        else p.set(k, String(v));
      }
      if (!opcoes.manterPagina && !("pagina" in valores)) p.delete("pagina");
      const qs = p.toString();
      iniciar(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [params, pathname, router],
  );

  return { params, definir, pendente, obter: (k: string) => params.get(k) ?? "" };
}
