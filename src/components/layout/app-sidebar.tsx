"use client";
import { ChevronDown, GraduationCap, HelpCircle, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { sair } from "@/features/auth/actions";
import { useSelos } from "@/features/shell/consultas";
import { useRealtime } from "@/hooks/use-realtime";
import { pode } from "@/lib/permissoes";
import type { AppRole } from "@/lib/supabase/database.types";
import { NAVEGACAO } from "./navegacao";

export function AppSidebar({ papel }: { papel: AppRole }) {
  const pathname = usePathname();
  const selos = useSelos();
  useRealtime(["solicitacoes", "cancelamentos", "atendimentos"], () => void selos.refetch());

  return (
    <Sidebar collapsible="icon" aria-label="Navegação principal">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="DIACA — Secretaria Acadêmica">
              <Link href="/painel">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                  <GraduationCap className="size-4" aria-hidden />
                </span>
                <span className="grid leading-tight">
                  <span className="font-semibold">DIACA</span>
                  <span className="text-xs opacity-80">Secretaria Acadêmica</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {NAVEGACAO.map((grupo) => {
          const itens = grupo.itens.filter((i) => !i.exige || pode(papel, i.exige));
          if (itens.length === 0) return null;
          return (
            <Collapsible key={grupo.titulo} defaultOpen className="group/collapsible">
              <SidebarGroup>
                <SidebarGroupLabel asChild>
                  <CollapsibleTrigger>
                    {grupo.titulo}
                    <ChevronDown className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-180" aria-hidden />
                  </CollapsibleTrigger>
                </SidebarGroupLabel>
                <CollapsibleContent>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {itens.map((item) => {
                        const ativo = pathname === item.href || pathname.startsWith(`${item.href}/`);
                        const valor = item.selo ? selos.data?.[item.selo] : undefined;
                        return (
                          <SidebarMenuItem key={item.href}>
                            <SidebarMenuButton asChild isActive={ativo} tooltip={item.titulo}>
                              <Link href={item.href} aria-current={ativo ? "page" : undefined}>
                                <item.icone aria-hidden />
                                <span>{item.titulo}</span>
                              </Link>
                            </SidebarMenuButton>
                            {valor ? (
                              <SidebarMenuBadge className="tabular" aria-label={`${valor} ${item.selo === "pendentes" ? "pendentes" : item.selo === "cancelamentosMes" ? "no mês" : "hoje"}`}>
                                {valor}
                              </SidebarMenuBadge>
                            ) : null}
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          );
        })}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Ajuda e atalhos" isActive={pathname === "/ajuda"}>
              <Link href="/ajuda">
                <HelpCircle aria-hidden />
                <span>Ajuda e atalhos</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Perfil" isActive={pathname === "/perfil"}>
              <Link href="/perfil">
                <UserRound aria-hidden />
                <span>Perfil</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <form action={sair}>
              <SidebarMenuButton type="submit" tooltip="Sair">
                <LogOut aria-hidden />
                <span>Sair</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
