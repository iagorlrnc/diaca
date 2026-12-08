"use client";
import { Suspense, useCallback, useState } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAtalhos } from "@/hooks/use-atalhos";
import type { AppRole } from "@/lib/supabase/database.types";
import { AppSidebar } from "./app-sidebar";
import { BuscaGlobal } from "./busca-global";
import { Topbar } from "./topbar";
import { SessaoProvider } from "./sessao-context";

function Atalhos({ abrirBusca }: { abrirBusca: () => void }) {
  useAtalhos(abrirBusca);
  return null;
}

export function AppShell({
  children,
  sidebarAberta,
  sessao,
}: {
  children: React.ReactNode;
  sidebarAberta: boolean;
  sessao: { id: string; nome: string; papel: AppRole; exercicio: number };
}) {
  const [busca, setBusca] = useState(false);
  const abrirBusca = useCallback(() => setBusca(true), []);
  return (
    <SessaoProvider valor={sessao}>
      <SidebarProvider defaultOpen={sidebarAberta}>
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2">
          Pular para o conteúdo
        </a>
        <AppSidebar papel={sessao.papel} />
        <SidebarInset>
          <Topbar papel={sessao.papel} exercicio={sessao.exercicio} abrirBusca={abrirBusca} />
          <main id="conteudo" className="flex-1 p-4 md:p-6" tabIndex={-1}>
            {children}
          </main>
        </SidebarInset>
        <BuscaGlobal aberta={busca} setAberta={setBusca} />
        <Suspense fallback={null}>
          <Atalhos abrirBusca={abrirBusca} />
        </Suspense>
      </SidebarProvider>
    </SessaoProvider>
  );
}
