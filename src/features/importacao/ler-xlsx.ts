// Leitura do .xlsx com SheetJS, convertendo para a estrutura neutra usada pelo analisador.
import * as XLSX from "xlsx";
import type { Celula, PlanilhaBruta } from "./tipos";

export function lerPlanilha(dados: ArrayBuffer | Uint8Array): PlanilhaBruta {
  const wb = XLSX.read(dados, { type: "array", cellDates: false, cellFormula: false, dense: false });
  return {
    abas: wb.SheetNames.map((nome) => {
      const ws = wb.Sheets[nome];
      const linhas: Record<number, Record<string, Celula>> = {};
      for (const endereco of Object.keys(ws)) {
        if (endereco.startsWith("!")) continue;
        const { c, r } = XLSX.utils.decode_cell(endereco);
        const cel = ws[endereco] as XLSX.CellObject;
        let valor: Celula = null;
        if (cel.t === "n") valor = typeof cel.v === "number" ? cel.v : Number(cel.v);
        else if (cel.t === "s") valor = String(cel.v ?? "");
        else if (cel.t === "b") valor = Boolean(cel.v);
        else if (cel.t === "d") valor = cel.w ?? String(cel.v);
        if (valor === null || valor === "") continue;
        const linha = r + 1;
        linhas[linha] ??= {};
        linhas[linha][XLSX.utils.encode_col(c)] = valor;
      }
      return { nome, linhas };
    }),
  };
}
