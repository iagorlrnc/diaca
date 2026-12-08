"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

function digitando(alvo: EventTarget | null) {
  const el = alvo as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable || !!el.closest("[role=dialog]");
}

/** Atalhos globais: g p, g c, g s, n (novo na tela atual), / e Ctrl+K (busca). */
export function useAtalhos(abrirBusca: () => void) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const prefixo = useRef<{ tecla: string; quando: number } | null>(null);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        abrirBusca();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || digitando(e.target)) return;
      const agora = Date.now();
      if (prefixo.current && prefixo.current.tecla === "g" && agora - prefixo.current.quando < 1000) {
        const destino = { p: "/painel", c: "/calendario", s: "/solicitacoes" }[e.key.toLowerCase()];
        prefixo.current = null;
        if (destino) {
          e.preventDefault();
          router.push(destino);
        }
        return;
      }
      if (e.key === "g") {
        prefixo.current = { tecla: "g", quando: agora };
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        abrirBusca();
        return;
      }
      if (e.key === "n" && !pathname.startsWith("/calendario")) {
        const p = new URLSearchParams(params.toString());
        p.set("novo", "1");
        router.push(`${pathname}?${p.toString()}`);
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [abrirBusca, router, pathname, params]);
}
