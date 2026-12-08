"use client";
import { AlertTriangle, Bell, CalendarClock, Copy, Moon, Plus, Search, Sun, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useTransition } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { definirExercicio } from "@/features/shell/actions";
import { useAlertas, type Alerta } from "@/features/shell/consultas";
import { useRealtime } from "@/hooks/use-realtime";
import { pode } from "@/lib/permissoes";
import type { AppRole } from "@/lib/supabase/database.types";
import { NOVOS, TITULOS_ROTA } from "./navegacao";

const ICONE_ALERTA: Record<Alerta["tipo"], typeof Bell> = {
  atrasada: CalendarClock,
  evento_proximo: CalendarClock,
  sei_duplicado: Copy,
  conflito: Users,
};

export function Topbar({ papel, exercicio, abrirBusca }: { papel: AppRole; exercicio: number; abrirBusca: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [pendente, iniciar] = useTransition();
  const alertas = useAlertas();
  useRealtime(["solicitacoes", "eventos", "cancelamentos"], () => void alertas.refetch());

  const segmentos = pathname.split("/").filter(Boolean);
  const anoAtual = new Date().getFullYear();
  const anos = Array.from(new Set([anoAtual - 2, anoAtual - 1, anoAtual, anoAtual + 1, exercicio])).sort();
  const qtdAlertas = alertas.data?.length ?? 0;

  return (
    <header data-topbar className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur">
      <SidebarTrigger aria-label="Recolher ou expandir a barra lateral" />
      <Separator orientation="vertical" className="h-5" />
      <Breadcrumb className="hidden min-w-0 md:block">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/painel">Início</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          {segmentos.map((s, i) => {
            const href = `/${segmentos.slice(0, i + 1).join("/")}`;
            const titulo = TITULOS_ROTA[s] ?? decodeURIComponent(s);
            const ultimo = i === segmentos.length - 1;
            return (
              <span key={href} className="contents">
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  {ultimo ? (
                    <BreadcrumbPage>{titulo}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <Link href={href}>{titulo}</Link>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </span>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex items-center gap-1.5">
        <Button variant="outline" size="sm" onClick={abrirBusca} className="hidden w-56 justify-start text-muted-foreground sm:flex">
          <Search aria-hidden />
          Buscar SEI, pessoa, evento…
          <kbd className="ml-auto rounded border px-1 text-[10px]">Ctrl K</kbd>
        </Button>
        <Button variant="ghost" size="icon" onClick={abrirBusca} className="sm:hidden" aria-label="Buscar">
          <Search />
        </Button>

        <Select
          value={String(exercicio)}
          onValueChange={(v) =>
            iniciar(async () => {
              await definirExercicio(Number(v));
              router.refresh();
            })
          }
          disabled={pendente}
        >
          <SelectTrigger size="sm" className="w-[104px]" aria-label="Exercício">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {anos.map((a) => (
              <SelectItem key={a} value={String(a)}>
                Exercício {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {pode(papel, "escrever") && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm">
                <Plus aria-hidden />
                Novo
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {NOVOS.map((n) => (
                <DropdownMenuItem key={n.href} asChild>
                  <Link href={n.href}>
                    <n.icone aria-hidden />
                    {n.titulo}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label={`Alertas: ${qtdAlertas}`}>
              <Bell />
              {qtdAlertas > 0 && (
                <span className="tabular absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-destructive px-1 text-[10px] leading-4 text-white">
                  {qtdAlertas}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96 p-0">
            <div className="border-b px-3 py-2 text-sm font-medium">Alertas</div>
            <ScrollArea className="max-h-96">
              {qtdAlertas === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">Nenhum alerta no momento.</p>
              ) : (
                <ul className="divide-y">
                  {alertas.data!.map((a) => {
                    const Icone = ICONE_ALERTA[a.tipo];
                    return (
                      <li key={a.id}>
                        <Link href={a.href} className="flex gap-2 px-3 py-2 text-sm hover:bg-muted">
                          <Icone className="mt-0.5 size-4 shrink-0 text-status-pendente" aria-hidden />
                          <span>
                            <span className="block font-medium">{a.titulo}</span>
                            <span className="block text-xs text-muted-foreground">{a.detalhe}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ScrollArea>
            {alertas.isError && (
              <p className="flex items-center gap-1 p-3 text-xs text-destructive">
                <AlertTriangle className="size-3" aria-hidden /> Não foi possível carregar os alertas.
              </p>
            )}
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Trocar tema">
              {resolvedTheme === "dark" ? <Moon /> : <Sun />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Tema</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setTheme("light")}>Claro</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme("dark")}>Escuro</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme("system")}>Igual ao sistema</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
