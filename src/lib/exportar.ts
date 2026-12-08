// Exportação de tabelas para XLSX e CSV (SheetJS), no navegador ou no servidor.
import * as XLSX from "xlsx";

export type ColunaExport<T> = { titulo: string; valor: (linha: T) => string | number | null | undefined };

export function montarAoa<T>(linhas: T[], colunas: ColunaExport<T>[]): (string | number)[][] {
  return [colunas.map((c) => c.titulo), ...linhas.map((l) => colunas.map((c) => c.valor(l) ?? ""))];
}

export function baixarXLSX<T>(nome: string, linhas: T[], colunas: ColunaExport<T>[], aba = "Dados") {
  const ws = XLSX.utils.aoa_to_sheet(montarAoa(linhas, colunas));
  ws["!cols"] = colunas.map((c) => ({ wch: Math.max(10, Math.min(60, c.titulo.length + 4)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, aba.slice(0, 31));
  XLSX.writeFile(wb, `${nome}.xlsx`);
}

export function baixarCSV<T>(nome: string, linhas: T[], colunas: ColunaExport<T>[]) {
  const ws = XLSX.utils.aoa_to_sheet(montarAoa(linhas, colunas));
  const csv = XLSX.utils.sheet_to_csv(ws, { FS: ";" });
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  baixarBlob(blob, `${nome}.csv`);
}

export function baixarBlob(blob: Blob, nomeArquivo: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
