"use client";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { BotaoExportar } from "@/components/comum/exportar";
import { SeloAtrasada, SeloSituacao, StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { diasEntre, formatarData, formatarPeriodo, hojeISO, limitesMes, MESES_CURTOS } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import {
  formatarNumero,
  ROTULO_CANAL,
  ROTULO_PUBLICO,
  ROTULO_STATUS,
  ROTULO_TIPO_PESSOA,
  ROTULO_TIPO_REGISTRO,
} from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { TipoPessoa } from "@/lib/supabase/database.types";

type TipoRelatorio = "mensal" | "evento" | "pessoa" | "cancelamentos" | "pendentes" | "atendimentos";

export function RelatoriosView({
  exercicio,
  orgaoNome,
  diasAlerta,
  relatorioInicial,
  eventos,
  pessoas,
}: {
  exercicio: number;
  orgaoNome: string;
  diasAlerta: number;
  relatorioInicial: string;
  eventos: { id: string; nome: string; data_inicio: string | null; data_fim: string | null }[];
  pessoas: { id: string; nome: string; tipo: TipoPessoa }[];
}) {
  const [tipo, setTipo] = useState<TipoRelatorio>(
    (["mensal", "evento", "pessoa", "cancelamentos", "pendentes", "atendimentos"].includes(relatorioInicial)
      ? relatorioInicial
      : "mensal") as TipoRelatorio,
  );
  const [mes, setMes] = useState<string>(String(new Date().getMonth() + 1));
  const [eventoId, setEventoId] = useState<string>("todos");
  const [pessoaId, setPessoaId] = useState<string>("todos");
  const [de, setDe] = useState(`${exercicio}-01-01`);
  const [ate, setAte] = useState(`${exercicio}-12-31`);

  const hoje = hojeISO();

  const { data, isFetching } = useQuery({
    queryKey: ["relatorio", tipo, exercicio, mes, eventoId, pessoaId, de, ate],
    queryFn: async () => {
      const supabase = createClient();

      if (tipo === "mensal") {
        const m = Number(mes) || 1;
        const { inicio, fim } = limitesMes(exercicio, m);
        const [solRes, cancRes, ateRes] = await Promise.all([
          supabase
            .from("vw_solicitacoes_resumo")
            .select("*")
            .eq("ano", exercicio)
            .eq("mes", m)
            .order("numero", { ascending: true }),
          supabase
            .from("vw_cancelamentos_resumo")
            .select("*")
            .is("desfeito_em", null)
            .gte("data_cancelamento", inicio)
            .lte("data_cancelamento", fim)
            .order("data_cancelamento", { ascending: true }),
          supabase
            .from("atendimentos")
            .select("*")
            .is("deleted_at", null)
            .gte("data", inicio)
            .lte("data", fim)
            .order("data", { ascending: true }),
        ]);
        return {
          solicitacoes: solRes.data ?? [],
          cancelamentos: cancRes.data ?? [],
          atendimentos: ateRes.data ?? [],
        };
      }

      if (tipo === "evento") {
        let q = supabase.from("vw_participacoes").select("*").eq("ano", exercicio).not("evento_id", "is", null).order("evento_nome").order("pessoa_nome").limit(5000);
        if (eventoId !== "todos") q = q.eq("evento_id", eventoId);
        const { data: rows, error } = await q;
        if (error) throw error;
        return { participacoes: rows ?? [] };
      }

      if (tipo === "pessoa") {
        let q = supabase.from("vw_participacoes").select("*").eq("ano", exercicio).order("pessoa_nome").order("data_registro", { ascending: false }).limit(5000);
        if (pessoaId !== "todos") q = q.eq("pessoa_id", pessoaId);
        const { data: rows, error } = await q;
        if (error) throw error;
        return { participacoes: rows ?? [] };
      }

      if (tipo === "cancelamentos") {
        const { data: rows, error } = await supabase
          .from("vw_cancelamentos_resumo")
          .select("*")
          .is("desfeito_em", null)
          .gte("data_cancelamento", de)
          .lte("data_cancelamento", ate)
          .order("data_cancelamento", { ascending: false });
        if (error) throw error;
        return { cancelamentos: rows ?? [] };
      }

      if (tipo === "pendentes") {
        const { data: rows, error } = await supabase
          .from("vw_solicitacoes_resumo")
          .select("*")
          .eq("ano", exercicio)
          .eq("status", "pendente")
          .order("data_registro", { ascending: true });
        if (error) throw error;
        return { solicitacoes: rows ?? [] };
      }

      const { data: rows, error } = await supabase
        .from("atendimentos")
        .select("*")
        .is("deleted_at", null)
        .gte("data", de)
        .lte("data", ate)
        .order("data", { ascending: false });
      if (error) throw error;
      return { atendimentos: rows ?? [] };
    },
  });

  // Linhas planificadas do relatório mensal (reproduzindo a aba do mês da planilha!)
  const linhasMensal = useMemo(() => {
    if (tipo !== "mensal" || !data?.solicitacoes) return [];
    const sols = data.solicitacoes.map((s) => ({
      data: formatarData(s.data_registro),
      numero: s.numero ? String(s.numero).padStart(2, "0") : "",
      sei: s.processo_sei,
      solicitante: s.nomes ?? "",
      regDoc: s.tipo === "registro_documentacao" ? 1 : "",
      regAtiv: s.tipo === "registro_atividade_educacional" ? 1 : "",
      analise: s.tipo === "analise_documentacao" ? 1 : "",
      infAcad: s.tipo === "informacao_academica" ? s.quantidade_pessoas : "",
      descricao: s.descricao,
      cancelamento: "" as number | string,
      status: ROTULO_STATUS[s.status],
      observacoes: s.observacoes ?? "",
    }));
    const cancs = (data.cancelamentos ?? []).map((c) => ({
      data: formatarData(c.data_cancelamento),
      numero: "",
      sei: c.processo_sei,
      solicitante: c.nomes_cancelados ?? "",
      regDoc: "" as number | string,
      regAtiv: "" as number | string,
      analise: "" as number | string,
      infAcad: "" as number | string,
      descricao: `Cancelamento — ${c.evento_nome ?? c.motivo_nome ?? ""}`,
      cancelamento: c.quantidade_pessoas,
      status: "Cancelado",
      observacoes: c.observacoes ?? "",
    }));
    return [...sols, ...cancs];
  }, [tipo, data]);

  // Agrupamento de cancelamentos por motivo
  const cancPorMotivo = useMemo(() => {
    if (tipo !== "cancelamentos" || !data?.cancelamentos) return [];
    const mapa = new Map<string, { motivo: string; registros: number; pessoas: number }>();
    for (const c of data.cancelamentos) {
      const m = c.motivo_nome ?? "Sem motivo";
      const cur = mapa.get(m) ?? { motivo: m, registros: 0, pessoas: 0 };
      cur.registros++;
      cur.pessoas += c.quantidade_pessoas;
      mapa.set(m, cur);
    }
    return Array.from(mapa.values()).sort((a, b) => b.pessoas - a.pessoas);
  }, [tipo, data]);

  // Colunas e linhas de exportação conforme o relatório ativo
  const configExport = useMemo((): { nome: string; colunas: ColunaExport<Record<string, unknown>>[]; linhas: Record<string, unknown>[] } => {
    if (tipo === "mensal") {
      return {
        nome: `relatorio-mensal-${MESES_CURTOS[Number(mes) - 1]}-${exercicio}`,
        colunas: [
          { titulo: "Data", valor: (l) => String(l.data ?? "") },
          { titulo: "N°", valor: (l) => String(l.numero ?? "") },
          { titulo: "Processo SEI", valor: (l) => String(l.sei ?? "") },
          { titulo: "Solicitante", valor: (l) => String(l.solicitante ?? "") },
          { titulo: "Reg. Documentação", valor: (l) => (l.regDoc as number | string) },
          { titulo: "Reg. Ativ. Educacional", valor: (l) => (l.regAtiv as number | string) },
          { titulo: "Análise Doc.", valor: (l) => (l.analise as number | string) },
          { titulo: "Informação Acadêmica", valor: (l) => (l.infAcad as number | string) },
          { titulo: "Descrição", valor: (l) => String(l.descricao ?? "") },
          { titulo: "Cancelamento", valor: (l) => (l.cancelamento as number | string) },
          { titulo: "Status", valor: (l) => String(l.status ?? "") },
          { titulo: "Observações", valor: (l) => String(l.observacoes ?? "") },
        ],
        linhas: linhasMensal as unknown as Record<string, unknown>[],
      };
    }
    if (tipo === "evento" || tipo === "pessoa") {
      return {
        nome: `relatorio-por-${tipo}-${exercicio}`,
        colunas: [
          { titulo: "Evento", valor: (l) => String(l.evento_nome ?? "") },
          { titulo: "Período", valor: (l) => formatarPeriodo(l.evento_inicio as string | null, l.evento_fim as string | null) },
          { titulo: "Participante", valor: (l) => String(l.pessoa_nome ?? "") },
          { titulo: "Tipo", valor: (l) => ROTULO_TIPO_PESSOA[l.pessoa_tipo as TipoPessoa] ?? "" },
          { titulo: "Processo SEI", valor: (l) => String(l.processo_sei ?? "") },
          { titulo: "Data registro", valor: (l) => formatarData(l.data_registro as string) },
          { titulo: "Situação", valor: (l) => (l.situacao === "cancelado" ? "Cancelado" : "Ativo") },
        ],
        linhas: (data?.participacoes ?? []) as unknown as Record<string, unknown>[],
      };
    }
    if (tipo === "cancelamentos") {
      return {
        nome: `relatorio-cancelamentos-${de}-a-${ate}`,
        colunas: [
          { titulo: "Data", valor: (l) => formatarData(l.data_cancelamento as string) },
          { titulo: "SEI", valor: (l) => String(l.processo_sei ?? "") },
          { titulo: "Evento", valor: (l) => String(l.evento_nome ?? "") },
          { titulo: "Pessoas", valor: (l) => Number(l.quantidade_pessoas ?? 0) },
          { titulo: "Nomes", valor: (l) => String(l.nomes_cancelados ?? "") },
          { titulo: "Motivo", valor: (l) => String(l.motivo_nome ?? "") },
          { titulo: "Solicitado por", valor: (l) => String(l.solicitado_por ?? "") },
        ],
        linhas: (data?.cancelamentos ?? []) as unknown as Record<string, unknown>[],
      };
    }
    if (tipo === "pendentes") {
      return {
        nome: `relatorio-pendentes-${exercicio}`,
        colunas: [
          { titulo: "Data", valor: (l) => formatarData(l.data_registro as string) },
          { titulo: "Dias pendente", valor: (l) => diasEntre(l.data_registro as string, hoje) },
          { titulo: "SEI", valor: (l) => String(l.processo_sei ?? "") },
          { titulo: "Tipo", valor: (l) => ROTULO_TIPO_REGISTRO[l.tipo as keyof typeof ROTULO_TIPO_REGISTRO] ?? "" },
          { titulo: "Solicitante(s)", valor: (l) => String(l.nomes ?? "") },
          { titulo: "Descrição", valor: (l) => String(l.descricao ?? "") },
          { titulo: "Pessoas", valor: (l) => Number(l.quantidade_pessoas ?? 0) },
        ],
        linhas: (data?.solicitacoes ?? []) as unknown as Record<string, unknown>[],
      };
    }
    return {
      nome: `relatorio-atendimentos-${de}-a-${ate}`,
      colunas: [
        { titulo: "Data", valor: (l) => formatarData(l.data as string) },
        { titulo: "Público", valor: (l) => ROTULO_PUBLICO[l.publico as "interno" | "externo"] ?? "" },
        { titulo: "Quantidade", valor: (l) => Number(l.quantidade ?? 0) },
        { titulo: "Canal", valor: (l) => ROTULO_CANAL[l.canal as keyof typeof ROTULO_CANAL] ?? "" },
        { titulo: "Assunto", valor: (l) => String(l.assunto ?? "") },
      ],
      linhas: (data?.atendimentos ?? []) as unknown as Record<string, unknown>[],
    };
  }, [tipo, mes, exercicio, de, ate, data, linhasMensal, hoje]);

  return (
    <div className="space-y-4">
      <CabecalhoPagina
        titulo="Relatórios"
        descricao="Relatórios gerenciais filtráveis com exportação XLSX, CSV e impressão em A4."
        acoes={
          <>
            <BotaoExportar
              nome={configExport.nome}
              colunas={configExport.colunas}
              obterLinhas={() => configExport.linhas}
              imprimir={false}
            />
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer aria-hidden /> Imprimir / PDF (A4)
            </Button>
          </>
        }
      />

      {/* Cabeçalho exclusivo de impressão A4 */}
      <div className="hidden border-b pb-3 print:block">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{orgaoNome} · DIACA — Secretaria Acadêmica</p>
        <h2 className="text-lg font-bold">
          Relatório: {tipo.toUpperCase()} — Exercício {exercicio}
        </h2>
        <p className="text-xs text-muted-foreground">Emitido em {formatarData(hoje)}</p>
      </div>

      <Tabs value={tipo} onValueChange={(v) => setTipo(v as TipoRelatorio)} className="nao-imprimir">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="mensal">Mensal (aba do mês)</TabsTrigger>
          <TabsTrigger value="evento">Por evento</TabsTrigger>
          <TabsTrigger value="pessoa">Por pessoa</TabsTrigger>
          <TabsTrigger value="cancelamentos">Cancelamentos</TabsTrigger>
          <TabsTrigger value="pendentes">Pendentes</TabsTrigger>
          <TabsTrigger value="atendimentos">Atendimentos</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Filtros específicos */}
      <div className="nao-imprimir flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        {tipo === "mensal" && (
          <div className="space-y-1">
            <Label htmlFor="rel-mes" className="text-xs">
              Mês ({exercicio})
            </Label>
            <Select value={mes} onValueChange={setMes}>
              <SelectTrigger id="rel-mes" size="sm" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MESES_CURTOS.map((m, i) => (
                  <SelectItem key={m} value={String(i + 1)}>
                    {m}/{exercicio}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {tipo === "evento" && (
          <div className="space-y-1">
            <Label htmlFor="rel-ev" className="text-xs">
              Evento
            </Label>
            <Select value={eventoId} onValueChange={setEventoId}>
              <SelectTrigger id="rel-ev" size="sm" className="w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os eventos do exercício</SelectItem>
                {eventos.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {tipo === "pessoa" && (
          <div className="space-y-1">
            <Label htmlFor="rel-pes" className="text-xs">
              Pessoa
            </Label>
            <Select value={pessoaId} onValueChange={setPessoaId}>
              <SelectTrigger id="rel-pes" size="sm" className="w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas as pessoas do exercício</SelectItem>
                {pessoas.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {(tipo === "cancelamentos" || tipo === "atendimentos") && (
          <>
            <div className="space-y-1">
              <Label htmlFor="rel-de" className="text-xs">
                De
              </Label>
              <Input id="rel-de" type="date" className="h-8 w-36" value={de} onChange={(e) => setDe(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rel-ate" className="text-xs">
                Até
              </Label>
              <Input id="rel-ate" type="date" className="h-8 w-36" value={ate} onChange={(e) => setAte(e.target.value)} />
            </div>
          </>
        )}

        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <FileSpreadsheet className="size-4" aria-hidden />
          {isFetching ? "Gerando relatório…" : `${formatarNumero(configExport.linhas.length)} linha(s)`}
        </div>
      </div>

      {/* Corpo do relatório */}
      {tipo === "mensal" && (
        <div className="space-y-3">
          {data?.atendimentos && (
            <div className="flex flex-wrap gap-4 rounded-lg border bg-card p-3 text-sm">
              <span>
                Atendimento Externo:{" "}
                <strong className="tabular">
                  {formatarNumero(
                    data.atendimentos.filter((a) => a.publico === "externo").reduce((s, a) => s + a.quantidade, 0),
                  )}
                </strong>
              </span>
              <span>
                Atendimento Interno:{" "}
                <strong className="tabular">
                  {formatarNumero(
                    data.atendimentos.filter((a) => a.publico === "interno").reduce((s, a) => s + a.quantidade, 0),
                  )}
                </strong>
              </span>
              <span>
                Inf. Acadêmica:{" "}
                <strong className="tabular">
                  {formatarNumero(
                    (data.solicitacoes ?? [])
                      .filter((s) => s.tipo === "informacao_academica")
                      .reduce((acc, s) => acc + s.quantidade_pessoas, 0),
                  )}
                </strong>
              </span>
              <span>
                Cancelamento:{" "}
                <strong className="tabular">
                  {formatarNumero((data.cancelamentos ?? []).reduce((acc, c) => acc + c.quantidade_pessoas, 0))}
                </strong>
              </span>
            </div>
          )}

          {linhasMensal.length === 0 ? (
            <EstadoVazio titulo="Nenhum registro neste mês" />
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N°</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>SEI</TableHead>
                    <TableHead>Solicitante(s)</TableHead>
                    <TableHead className="text-right">G</TableHead>
                    <TableHead className="text-right">H</TableHead>
                    <TableHead className="text-right">I</TableHead>
                    <TableHead className="text-right">J</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">L</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhasMensal.map((l, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="tabular text-xs">{l.numero}</TableCell>
                      <TableCell className="tabular whitespace-nowrap text-xs">{l.data}</TableCell>
                      <TableCell className="tabular font-mono text-xs whitespace-nowrap">{l.sei}</TableCell>
                      <TableCell className="max-w-44 truncate text-xs">{l.solicitante || "—"}</TableCell>
                      <TableCell className="tabular text-right text-xs">{l.regDoc}</TableCell>
                      <TableCell className="tabular text-right text-xs">{l.regAtiv}</TableCell>
                      <TableCell className="tabular text-right text-xs">{l.analise}</TableCell>
                      <TableCell className="tabular text-right text-xs font-medium">{l.infAcad}</TableCell>
                      <TableCell className="max-w-xs truncate text-xs">{l.descricao}</TableCell>
                      <TableCell className="tabular text-right text-xs font-medium text-status-cancelada">
                        {l.cancelamento}
                      </TableCell>
                      <TableCell className="text-xs">{l.status}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {(tipo === "evento" || tipo === "pessoa") && (
        <div className="overflow-x-auto rounded-lg border bg-card">
          {!data?.participacoes || data.participacoes.length === 0 ? (
            <EstadoVazio titulo="Nenhuma participação encontrada" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{tipo === "evento" ? "Evento" : "Pessoa"}</TableHead>
                  <TableHead>{tipo === "evento" ? "Participante" : "Evento"}</TableHead>
                  <TableHead>Período do evento</TableHead>
                  <TableHead>SEI</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.participacoes.map((p) => (
                  <TableRow key={p.participante_id}>
                    <TableCell className="font-medium">
                      {tipo === "evento" ? p.evento_nome : p.pessoa_nome}
                    </TableCell>
                    <TableCell>{tipo === "evento" ? p.pessoa_nome : p.evento_nome ?? "—"}</TableCell>
                    <TableCell className="tabular whitespace-nowrap text-xs">
                      {formatarPeriodo(p.evento_inicio, p.evento_fim)}
                    </TableCell>
                    <TableCell className="tabular font-mono text-xs whitespace-nowrap">{p.processo_sei}</TableCell>
                    <TableCell>
                      <StatusBadge status={p.situacao === "cancelado" ? "cancelada" : p.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {tipo === "cancelamentos" && (
        <div className="space-y-4">
          {cancPorMotivo.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Resumo por motivo</CardTitle>
                <CardDescription>
                  Período de {formatarData(de)} a {formatarData(ate)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Motivo</TableHead>
                      <TableHead className="text-right">Registros</TableHead>
                      <TableHead className="text-right">Pessoas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cancPorMotivo.map((m) => (
                      <TableRow key={m.motivo}>
                        <TableCell className="font-medium">{m.motivo}</TableCell>
                        <TableCell className="tabular text-right">{formatarNumero(m.registros)}</TableCell>
                        <TableCell className="tabular text-right font-semibold">{formatarNumero(m.pessoas)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
          <div className="overflow-x-auto rounded-lg border bg-card">
            {!data?.cancelamentos || data.cancelamentos.length === 0 ? (
              <EstadoVazio titulo="Nenhum cancelamento no período" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>SEI</TableHead>
                    <TableHead>Evento</TableHead>
                    <TableHead>Nomes</TableHead>
                    <TableHead className="text-right">Pessoas</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Situação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.cancelamentos.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="tabular whitespace-nowrap text-xs">{formatarData(c.data_cancelamento)}</TableCell>
                      <TableCell className="tabular font-mono text-xs whitespace-nowrap">{c.processo_sei}</TableCell>
                      <TableCell className="max-w-xs truncate text-xs">{c.evento_nome ?? "—"}</TableCell>
                      <TableCell className="max-w-xs truncate text-xs">{c.nomes_cancelados ?? "—"}</TableCell>
                      <TableCell className="tabular text-right font-medium">{c.quantidade_pessoas}</TableCell>
                      <TableCell className="text-xs">{c.motivo_nome ?? "—"}</TableCell>
                      <TableCell>
                        <SeloSituacao ativo={!c.desfeito_em} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      )}

      {tipo === "pendentes" && (
        <div className="overflow-x-auto rounded-lg border bg-card">
          {!data?.solicitacoes || data.solicitacoes.length === 0 ? (
            <EstadoVazio titulo="Nenhuma solicitação pendente neste exercício" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Espera</TableHead>
                  <TableHead>SEI</TableHead>
                  <TableHead>Solicitante(s)</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Pessoas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.solicitacoes.map((s) => {
                  const dias = diasEntre(s.data_registro, hoje);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="tabular whitespace-nowrap text-xs">{formatarData(s.data_registro)}</TableCell>
                      <TableCell className="tabular whitespace-nowrap text-right text-xs">
                        {dias}d {dias > diasAlerta && <SeloAtrasada dias={dias} />}
                      </TableCell>
                      <TableCell className="tabular font-mono text-xs whitespace-nowrap">{s.processo_sei}</TableCell>
                      <TableCell className="max-w-xs truncate text-xs">{s.nomes ?? "—"}</TableCell>
                      <TableCell className="max-w-md truncate text-xs">{s.descricao}</TableCell>
                      <TableCell className="tabular text-right font-medium">{s.quantidade_pessoas}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {tipo === "atendimentos" && (
        <div className="overflow-x-auto rounded-lg border bg-card">
          {!data?.atendimentos || data.atendimentos.length === 0 ? (
            <EstadoVazio titulo="Nenhum atendimento no período" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Público</TableHead>
                  <TableHead>Canal</TableHead>
                  <TableHead>Assunto</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.atendimentos.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="tabular whitespace-nowrap text-xs">{formatarData(a.data)}</TableCell>
                    <TableCell className="text-xs">{ROTULO_PUBLICO[a.publico]}</TableCell>
                    <TableCell className="text-xs">{ROTULO_CANAL[a.canal]}</TableCell>
                    <TableCell className="text-xs">
                      {a.assunto || (a.consolidado ? "Total mensal importado" : "Atendimento rápido")}
                    </TableCell>
                    <TableCell className="tabular text-right font-semibold">{formatarNumero(a.quantidade)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </div>
  );
}
