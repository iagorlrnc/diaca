"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useParametrosUrl } from "@/hooks/use-url";

export function Paginacao({ total, pagina, porPagina, resumo }: { total: number; pagina: number; porPagina: number; resumo?: React.ReactNode }) {
  const { definir, pendente } = useParametrosUrl();
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  return (
    <div className="nao-imprimir flex flex-wrap items-center justify-between gap-3 py-3 text-sm" aria-busy={pendente}>
      <div className="tabular text-muted-foreground" aria-live="polite">
        {resumo}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">Por página</span>
        <Select value={String(porPagina)} onValueChange={(v) => definir({ porPagina: v })}>
          <SelectTrigger size="sm" className="w-20" aria-label="Itens por página">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[25, 50, 100].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="tabular">
          Página {pagina} de {paginas}
        </span>
        <Button variant="outline" size="icon-sm" disabled={pagina <= 1} onClick={() => definir({ pagina: pagina - 1 })} aria-label="Página anterior">
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" disabled={pagina >= paginas} onClick={() => definir({ pagina: pagina + 1 })} aria-label="Próxima página">
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

/** Lê página e tamanho da URL com limites seguros. */
export function lerPaginacao(sp: Record<string, string | string[] | undefined>) {
  const porPagina = [25, 50, 100].includes(Number(sp.porPagina)) ? Number(sp.porPagina) : 25;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  return { pagina, porPagina, de: (pagina - 1) * porPagina, ate: pagina * porPagina - 1 };
}
