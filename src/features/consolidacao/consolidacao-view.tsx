"use client";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Printer } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { BotaoExportar } from "@/components/comum/exportar";
import { StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { formatarData, limitesMes, MESES_CURTOS } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { formatarNumero, ROTULO_CANAL, ROTULO_PUBLICO } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { ConsolidacaoMensal } from "@/lib/supabase/database.types";

type LinhaKey =
  | "informacao_academica"
  | "cancelamento"
  | "subtotal_secretaria"
  | "saldo_ativo"
  | "registro_documentacao"
  | "registro_atividade_educacional"
  | "analise_documentacao"
  | "atendimento_externo"
  | "atendimento_interno"
  | "atendimento_total";

type LinhaMatriz = {
  chave: LinhaKey;
  rotulo: string;
  destaque?: boolean;
  sutil?: boolean;
  clicavel: boolean;
  valores: number[]; // 12 meses
  total: number;
};

type CelulaSelecionada = { linha: LinhaMatriz; mes: number | null }; // mes = null => ano inteiro

export function ConsolidacaoView({ exercicio, dados }: { exercicio: number; dados: ConsolidacaoMensal[] }) {
  const [celula, setCelula] = useState<CelulaSelecionada | null>(null);

  const linhas: LinhaMatriz[] = useMemo(() => {
    const mapa = new Map(dados.map((d) => [d.mes, d]));
    const extrair = (fn: (d: ConsolidacaoMensal | undefined) => number) => {
      const valores = Array.from({ length: 12 }, (_, i) => fn(mapa.get(i + 1)));
      return { valores, total: valores.reduce((a, b) => a + b, 0) };
    };

    return [
      { chave: "informacao_academica", rotulo: "Informação Acadêmica", clicavel: true, ...extrair((d) => d?.informacao_academica ?? 0) },
      { chave: "cancelamento", rotulo: "Cancelamento", clicavel: true, ...extrair((d) => d?.cancelamento ?? 0) },
      {
        chave: "subtotal_secretaria",
        rotulo: "SECRETARIA ACADÊMICA",
        destaque: true,
        clicavel: false,
        ...extrair((d) => d?.subtotal_secretaria ?? 0),
      },
      {
        chave: "saldo_ativo",
        rotulo: "Saldo de pessoas ativas (IA − Canc.)",
        sutil: true,
        clicavel: false,
        ...extrair((d) => (d?.informacao_academica ?? 0) - (d?.cancelamento ?? 0)),
      },
      {
        chave: "registro_documentacao",
        rotulo: "Registro de Documentação",
        clicavel: true,
        ...extrair((d) => d?.registro_documentacao ?? 0),
      },
      {
        chave: "registro_atividade_educacional",
        rotulo: "Registro de Atividade Educacional",
        clicavel: true,
        ...extrair((d) => d?.registro_atividade_educacional ?? 0),
      },
      {
        chave: "analise_documentacao",
        rotulo: "Análise de Documentação",
        clicavel: true,
        ...extrair((d) => d?.analise_documentacao ?? 0),
      },
      {
        chave: "atendimento_externo",
        rotulo: "Atendimento Externo",
        clicavel: true,
        ...extrair((d) => d?.atendimento_externo ?? 0),
      },
      {
        chave: "atendimento_interno",
        rotulo: "Atendimento Interno",
        clicavel: true,
        ...extrair((d) => d?.atendimento_interno ?? 0),
      },
      {
        chave: "atendimento_total",
        rotulo: "ATENDIMENTO",
        destaque: true,
        clicavel: true,
        ...extrair((d) => d?.atendimento_total ?? 0),
      },
    ];
  }, [dados]);

  // Busca detalhamento dos registros que compõem a célula clicada
  const { data: detalheCelula, isLoading: carregandoDetalhe } = useQuery({
    queryKey: ["consolidacao-detalhe", exercicio, celula?.linha.chave, celula?.mes],
    enabled: Boolean(celula),
    queryFn: async () => {
      const supabase = createClient();
      const chave = celula!.linha.chave;
      const mes = celula!.mes;
      const intervalo = mes ? limitesMes(exercicio, mes) : { inicio: `${exercicio}-01-01`, fim: `${exercicio}-12-31` };

      if (
        chave === "informacao_academica" ||
        chave === "registro_documentacao" ||
        chave === "registro_atividade_educacional" ||
        chave === "analise_documentacao"
      ) {
        let q = supabase
          .from("vw_solicitacoes_resumo")
          .select("id, numero, data_registro, processo_sei, nomes, evento_nome, descricao, quantidade_pessoas, status")
          .eq("ano", exercicio)
          .eq("tipo", chave)
          .order("data_registro", { ascending: true })
          .order("numero", { ascending: true });
        if (mes) q = q.eq("mes", mes);
        const { data, error } = await q;
        if (error) throw error;
        return { tipo: "solicitacoes" as const, itens: data ?? [] };
      }

      if (chave === "cancelamento") {
        const { data, error } = await supabase
          .from("vw_cancelamentos_resumo")
          .select("id, data_cancelamento, processo_sei, evento_nome, nomes_cancelados, quantidade_pessoas, motivo_nome")
          .is("desfeito_em", null)
          .gte("data_cancelamento", intervalo.inicio)
          .lte("data_cancelamento", intervalo.fim)
          .order("data_cancelamento", { ascending: true });
        if (error) throw error;
        return { tipo: "cancelamentos" as const, itens: data ?? [] };
      }

      let qAt = supabase
        .from("atendimentos")
        .select("id, data, publico, quantidade, canal, assunto, consolidado")
        .is("deleted_at", null)
        .gte("data", intervalo.inicio)
        .lte("data", intervalo.fim)
        .order("data", { ascending: true });
      if (chave === "atendimento_externo") qAt = qAt.eq("publico", "externo");
      else if (chave === "atendimento_interno") qAt = qAt.eq("publico", "interno");
      const { data, error } = await qAt;
      if (error) throw error;
      return { tipo: "atendimentos" as const, itens: data ?? [] };
    },
  });

  // Exportação no layout exato da aba Consolidação da planilha original
  const exportarFormatoOriginal = () => {
    const porChave = Object.fromEntries(linhas.map((l) => [l.chave, l])) as Record<LinhaKey, LinhaMatriz>;
    const linhaAoa = (titulo: string, l: LinhaMatriz) => [titulo, ...l.valores, l.total];
    const aoa: (string | number)[][] = [
      [`DIACA ${exercicio} — SECRETARIA ACADÊMICA — CONSOLIDAÇÃO`],
      [],
      ["INDICADOR", ...MESES_CURTOS, "SUBTT"],
      linhaAoa("Informação Acadêmica", porChave.informacao_academica),
      linhaAoa("Cancelamento", porChave.cancelamento),
      linhaAoa("SECRETARIA ACADÊMICA", porChave.subtotal_secretaria),
      [],
      linhaAoa("Atendimento Externo", porChave.atendimento_externo),
      linhaAoa("Atendimento Interno", porChave.atendimento_interno),
      linhaAoa("ATENDIMENTO", porChave.atendimento_total),
      [],
      ["REGISTROS ACADÊMICOS E SALDO (COMPLEMENTO DIACA)"],
      linhaAoa("Registro de Documentação", porChave.registro_documentacao),
      linhaAoa("Registro de Atividade Educacional", porChave.registro_atividade_educacional),
      linhaAoa("Análise de Documentação", porChave.analise_documentacao),
      linhaAoa("Saldo de pessoas ativas (IA - Cancelamento)", porChave.saldo_ativo),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 36 }, ...Array.from({ length: 13 }, () => ({ wch: 9 }))];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Consolidação");
    XLSX.writeFile(wb, `DIACA_${exercicio}_Consolidacao.xlsx`);
    toast.success("Planilha de Consolidação gerada.");
  };

  const colsGenericas: ColunaExport<LinhaMatriz>[] = [
    { titulo: "Indicador", valor: (l) => l.rotulo },
    ...MESES_CURTOS.map((m, idx) => ({ titulo: m, valor: (l: LinhaMatriz) => l.valores[idx] })),
    { titulo: "SUBTT", valor: (l) => l.total },
  ];

  return (
    <div className="imprimir-paisagem space-y-4">
      <AtualizarAoMudar tabelas={["solicitacoes", "cancelamentos", "atendimentos"]} />

      <CabecalhoPagina
        titulo={`Consolidação ${exercicio}`}
        descricao="Matriz anual calculada automaticamente a partir dos lançamentos. Clique em qualquer número para ver o detalhamento."
        acoes={
          <>
            <Button size="sm" onClick={exportarFormatoOriginal}>
              <FileSpreadsheet aria-hidden /> Exportar no formato da planilha original
            </Button>
            <BotaoExportar
              nome={`consolidacao-${exercicio}`}
              colunas={colsGenericas}
              obterLinhas={() => linhas}
              imprimir={false}
            />
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer aria-hidden /> Imprimir A4
            </Button>
          </>
        }
      />

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60">
              <TableHead className="min-w-60 font-semibold">Indicador</TableHead>
              {MESES_CURTOS.map((m) => (
                <TableHead key={m} className="w-16 text-right font-semibold">
                  {m}
                </TableHead>
              ))}
              <TableHead className="w-20 border-l bg-muted/80 text-right font-bold">SUBTT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((linha) => (
              <TableRow
                key={linha.chave}
                className={
                  linha.destaque
                    ? "bg-primary/10 font-semibold"
                    : linha.sutil
                      ? "bg-muted/30 text-muted-foreground"
                      : ""
                }
              >
                <TableCell className={linha.destaque ? "font-bold tracking-tight" : ""}>{linha.rotulo}</TableCell>
                {linha.valores.map((val, idx) => (
                  <TableCell key={idx} className="tabular p-1 text-right">
                    {linha.clicavel && val > 0 ? (
                      <button
                        type="button"
                        onClick={() => setCelula({ linha, mes: idx + 1 })}
                        className="w-full rounded px-2 py-1 text-right hover:bg-primary/15 hover:text-primary"
                        aria-label={`Detalhar ${linha.rotulo} em ${MESES_CURTOS[idx]}: ${val}`}
                      >
                        {formatarNumero(val)}
                      </button>
                    ) : (
                      <span className="px-2 py-1">{formatarNumero(val)}</span>
                    )}
                  </TableCell>
                ))}
                <TableCell className="tabular border-l bg-muted/40 p-1 text-right font-bold">
                  {linha.clicavel && linha.total > 0 ? (
                    <button
                      type="button"
                      onClick={() => setCelula({ linha, mes: null })}
                      className="w-full rounded px-2 py-1 text-right hover:bg-primary/15 hover:text-primary"
                      aria-label={`Detalhar total anual de ${linha.rotulo}: ${linha.total}`}
                    >
                      {formatarNumero(linha.total)}
                    </button>
                  ) : (
                    <span className="px-2 py-1">{formatarNumero(linha.total)}</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Detalhamento ao clicar na célula */}
      <Sheet open={Boolean(celula)} onOpenChange={(v) => !v && setCelula(null)}>
        <SheetContent className="w-full sm:max-w-2xl">
          {celula && (
            <>
              <SheetHeader>
                <SheetTitle>{celula.linha.rotulo}</SheetTitle>
                <SheetDescription>
                  {celula.mes ? `${MESES_CURTOS[celula.mes - 1]}/${exercicio}` : `Exercício ${exercicio} completo`} · Total:{" "}
                  <strong className="tabular">
                    {formatarNumero(celula.mes ? celula.linha.valores[celula.mes - 1] : celula.linha.total)}
                  </strong>
                </SheetDescription>
              </SheetHeader>
              <ScrollArea className="flex-1 px-4 pb-4">
                {carregandoDetalhe ? (
                  <p className="text-sm text-muted-foreground">Carregando registros…</p>
                ) : !detalheCelula || detalheCelula.itens.length === 0 ? (
                  <EstadoVazio titulo="Nenhum registro encontrado" />
                ) : detalheCelula.tipo === "solicitacoes" ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>N°</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>SEI</TableHead>
                        <TableHead>Solicitante / Descrição</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detalheCelula.itens.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="tabular text-xs text-muted-foreground">
                            {s.numero ? String(s.numero).padStart(2, "0") : "—"}
                          </TableCell>
                          <TableCell className="tabular whitespace-nowrap text-xs">{formatarData(s.data_registro)}</TableCell>
                          <TableCell className="tabular font-mono text-xs whitespace-nowrap">
                            <Link href={`/solicitacoes?ver=${s.id}`} className="text-primary hover:underline">
                              {s.processo_sei}
                            </Link>
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className="truncate text-xs font-medium">{s.nomes || s.evento_nome || s.descricao}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{s.descricao}</p>
                          </TableCell>
                          <TableCell className="tabular text-right font-medium">{s.quantidade_pessoas}</TableCell>
                          <TableCell>
                            <StatusBadge status={s.status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : detalheCelula.tipo === "cancelamentos" ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>SEI</TableHead>
                        <TableHead>Evento / Nomes</TableHead>
                        <TableHead className="text-right">Pessoas</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detalheCelula.itens.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="tabular whitespace-nowrap text-xs">{formatarData(c.data_cancelamento)}</TableCell>
                          <TableCell className="tabular font-mono text-xs whitespace-nowrap">
                            <Link href={`/processos?sei=${c.processo_sei}`} className="text-primary hover:underline">
                              {c.processo_sei}
                            </Link>
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className="truncate text-xs font-medium">{c.evento_nome ?? "—"}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{c.nomes_cancelados ?? c.motivo_nome}</p>
                          </TableCell>
                          <TableCell className="tabular text-right font-medium">{c.quantidade_pessoas}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Público</TableHead>
                        <TableHead>Canal</TableHead>
                        <TableHead>Assunto / Tipo</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detalheCelula.itens.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="tabular whitespace-nowrap text-xs">{formatarData(a.data)}</TableCell>
                          <TableCell className="text-xs">{ROTULO_PUBLICO[a.publico]}</TableCell>
                          <TableCell className="text-xs">{ROTULO_CANAL[a.canal]}</TableCell>
                          <TableCell className="text-xs">
                            {a.assunto || (a.consolidado ? "Total mensal importado" : "Atendimento rápido")}
                          </TableCell>
                          <TableCell className="tabular text-right font-medium">{formatarNumero(a.quantidade)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </ScrollArea>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
