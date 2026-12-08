"use client";
import { Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { baixarCSV, baixarXLSX, type ColunaExport } from "@/lib/exportar";

/** Botão de exportação. `obterLinhas` pode buscar todas as páginas antes de exportar. */
export function BotaoExportar<T>({
  nome,
  colunas,
  obterLinhas,
  imprimir = true,
}: {
  nome: string;
  colunas: ColunaExport<T>[];
  obterLinhas: () => Promise<T[]> | T[];
  imprimir?: boolean;
}) {
  const exportar = async (formato: "xlsx" | "csv") => {
    try {
      const linhas = await obterLinhas();
      if (formato === "xlsx") baixarXLSX(nome, linhas, colunas);
      else baixarCSV(nome, linhas, colunas);
      toast.success(`Exportadas ${linhas.length.toLocaleString("pt-BR")} linhas.`);
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível exportar.");
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Download aria-hidden />
          Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => exportar("xlsx")}>
          <FileSpreadsheet aria-hidden /> Planilha (XLSX)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => exportar("csv")}>
          <FileText aria-hidden /> CSV
        </DropdownMenuItem>
        {imprimir && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => window.print()}>
              <Printer aria-hidden /> Imprimir / PDF (A4)
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
