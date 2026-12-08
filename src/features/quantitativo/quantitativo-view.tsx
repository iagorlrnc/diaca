"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Calendar, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { BotaoExportar } from "@/components/comum/exportar";
import { Indicador } from "@/components/comum/indicador";
import { StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarData, formatarPeriodo, MESES_CURTOS } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { formatarNumero, ROTULO_TIPO_PESSOA } from "@/lib/rotulos";
import type { ConsolidacaoMensal, EventoResumo, Participacao, PublicoAtendimento, TipoPessoa } from "@/lib/supabase/database.types";

type AtendSimples = { data: string; publico: PublicoAtendimento; quantidade: number; consolidado: boolean };

function variacaoTexto(atual: number, anterior: number) {
  if (anterior === 0) return atual > 0 ? `+${atual} (novo)` : "Estável";
  const dif = atual - anterior;
  const pct = (dif / anterior) * 100;
  const sinal = dif > 0 ? "+" : "";
  return `${sinal}${formatarNumero(dif)} (${sinal}${pct.toFixed(1).replace(".", ",")}%)`;
}

export function QuantitativoView({
  exercicio,
  mesSelecionado,
  abaInicial,
  consolidacao,
  participacoes,
  atendimentos,
  eventos,
}: {
  exercicio: number;
  mesSelecionado: number | null;
  abaInicial: string;
  consolidacao: ConsolidacaoMensal[];
  participacoes: Participacao[];
  atendimentos: AtendSimples[];
  eventos: EventoResumo[];
}) {
  const { definir } = useParametrosUrl();
  const [eventoDetalheId, setEventoDetalheId] = useState<string | null>(null);

  const mesesCompletos = useMemo(() => {
    const mapa = new Map(consolidacao.map((c) => [c.mes, c]));
    return MESES_CURTOS.map((rotulo, idx) => {
      const m = idx + 1;
      const r = mapa.get(m);
      return {
        mes: m,
        rotulo,
        informacao_academica: r?.informacao_academica ?? 0,
        cancelamento: r?.cancelamento ?? 0,
        subtotal_secretaria: r?.subtotal_secretaria ?? 0,
        registro_documentacao: r?.registro_documentacao ?? 0,
        registro_atividade_educacional: r?.registro_atividade_educacional ?? 0,
        analise_documentacao: r?.analise_documentacao ?? 0,
        atendimento_externo: r?.atendimento_externo ?? 0,
        atendimento_interno: r?.atendimento_interno ?? 0,
        atendimento_total: r?.atendimento_total ?? 0,
      };
    });
  }, [consolidacao]);

  // Métricas do período selecionado (mês escolhido ou ano inteiro)
  const fatia = mesSelecionado ? mesesCompletos.filter((m) => m.mes === mesSelecionado) : mesesCompletos;
  const pessoasSolicitadas = fatia.reduce((s, m) => s + m.informacao_academica, 0);
  const pessoasCanceladas = fatia.reduce((s, m) => s + m.cancelamento, 0);
  const pessoasAtivas = Math.max(0, pessoasSolicitadas - pessoasCanceladas);
  const taxaCancelamento = pessoasSolicitadas > 0 ? (pessoasCanceladas / pessoasSolicitadas) * 100 : 0;
  const totalAtendimentos = fatia.reduce((s, m) => s + m.atendimento_total, 0);

  // Comparação com o mês anterior
  const mesRef = mesSelecionado ?? Math.max(...consolidacao.map((c) => c.mes), new Date().getMonth() + 1);
  const atualMes = mesesCompletos[mesRef - 1];
  const anteriorMes = mesRef > 1 ? mesesCompletos[mesRef - 2] : null;

  // Ranking por evento no período
  const porEvento = useMemo(() => {
    const mapa = new Map<
      string,
      {
        id: string;
        nome: string;
        data_inicio: string | null;
        data_fim: string | null;
        local: string;
        solicitadas: number;
        ativas: number;
        canceladas: number;
        seis: Set<string>;
      }
    >();
    const mapEv = new Map(eventos.map((e) => [e.id, e]));
    for (const p of participacoes) {
      if (!p.evento_id) continue;
      const ev = mapEv.get(p.evento_id);
      let item = mapa.get(p.evento_id);
      if (!item) {
        item = {
          id: p.evento_id,
          nome: p.evento_nome ?? ev?.nome ?? "Evento",
          data_inicio: p.evento_inicio ?? ev?.data_inicio ?? null,
          data_fim: p.evento_fim ?? ev?.data_fim ?? null,
          local: [p.evento_cidade ?? ev?.cidade, p.evento_uf ?? ev?.uf].filter(Boolean).join("/") || "—",
          solicitadas: 0,
          ativas: 0,
          canceladas: 0,
          seis: new Set(),
        };
        mapa.set(p.evento_id, item);
      }
      item.solicitadas++;
      if (p.situacao === "cancelado") item.canceladas++;
      else item.ativas++;
      item.seis.add(p.processo_sei);
    }
    return Array.from(mapa.values())
      .map((x) => ({ ...x, qtdSei: x.seis.size }))
      .sort((a, b) => b.solicitadas - a.solicitadas);
  }, [participacoes, eventos]);

  const participantesEventoDetalhe = useMemo(
    () => (eventoDetalheId ? participacoes.filter((p) => p.evento_id === eventoDetalheId) : []),
    [participacoes, eventoDetalheId],
  );
  const eventoDetalheInfo = porEvento.find((e) => e.id === eventoDetalheId);

  // Ranking por pessoa
  const porPessoa = useMemo(() => {
    const mapa = new Map<string, { id: string; nome: string; tipo: TipoPessoa; total: number; ativas: number; canceladas: number }>();
    for (const p of participacoes) {
      let item = mapa.get(p.pessoa_id);
      if (!item) {
        item = { id: p.pessoa_id, nome: p.pessoa_nome, tipo: p.pessoa_tipo, total: 0, ativas: 0, canceladas: 0 };
        mapa.set(p.pessoa_id, item);
      }
      item.total++;
      if (p.situacao === "cancelado") item.canceladas++;
      else item.ativas++;
    }
    return Array.from(mapa.values()).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
  }, [participacoes]);

  // Por tipo de pessoa
  const porTipoPessoa = useMemo(() => {
    const mapa = new Map<TipoPessoa, { tipo: TipoPessoa; rotulo: string; participacoes: number; pessoasUnicas: Set<string> }>();
    for (const p of participacoes) {
      let item = mapa.get(p.pessoa_tipo);
      if (!item) {
        item = { tipo: p.pessoa_tipo, rotulo: ROTULO_TIPO_PESSOA[p.pessoa_tipo], participacoes: 0, pessoasUnicas: new Set() };
        mapa.set(p.pessoa_tipo, item);
      }
      item.participacoes++;
      item.pessoasUnicas.add(p.pessoa_id);
    }
    const tot = participacoes.length || 1;
    return Array.from(mapa.values())
      .map((x) => ({
        tipo: x.tipo,
        rotulo: x.rotulo,
        participacoes: x.participacoes,
        pessoasUnicas: x.pessoasUnicas.size,
        percentual: (x.participacoes / tot) * 100,
      }))
      .sort((a, b) => b.participacoes - a.participacoes);
  }, [participacoes]);

  // Por público (atendimentos diários — média diária e dia de pico)
  const porDiaPublico = useMemo(() => {
    const mapa = new Map<string, { data: string; interno: number; externo: number; total: number; consolidado: boolean }>();
    for (const a of atendimentos) {
      let item = mapa.get(a.data);
      if (!item) {
        item = { data: a.data, interno: 0, externo: 0, total: 0, consolidado: a.consolidado };
        mapa.set(a.data, item);
      }
      if (a.publico === "interno") item.interno += a.quantidade;
      else item.externo += a.quantidade;
      item.total += a.quantidade;
      if (!a.consolidado) item.consolidado = false;
    }
    const lista = Array.from(mapa.values()).sort((a, b) => b.data.localeCompare(a.data));
    const diarios = lista.filter((d) => !d.consolidado);
    const mediaDiaria = diarios.length > 0 ? diarios.reduce((s, d) => s + d.total, 0) / diarios.length : 0;
    const pico = diarios.sort((a, b) => b.total - a.total)[0] ?? null;
    return { lista, mediaDiaria, pico, diasComLancamento: diarios.length };
  }, [atendimentos]);

  const colsMes: ColunaExport<(typeof mesesCompletos)[number]>[] = [
    { titulo: "Mês", valor: (m) => m.rotulo },
    { titulo: "Informação Acadêmica", valor: (m) => m.informacao_academica },
    { titulo: "Cancelamento", valor: (m) => m.cancelamento },
    { titulo: "Subtotal Secretaria", valor: (m) => m.subtotal_secretaria },
    { titulo: "Reg. Documentação", valor: (m) => m.registro_documentacao },
    { titulo: "Reg. Ativ. Educacional", valor: (m) => m.registro_atividade_educacional },
    { titulo: "Análise Doc.", valor: (m) => m.analise_documentacao },
    { titulo: "Atend. Externo", valor: (m) => m.atendimento_externo },
    { titulo: "Atend. Interno", valor: (m) => m.atendimento_interno },
    { titulo: "Total Atendimentos", valor: (m) => m.atendimento_total },
  ];

  const colsEvento: ColunaExport<(typeof porEvento)[number]>[] = [
    { titulo: "Evento", valor: (e) => e.nome },
    { titulo: "Período", valor: (e) => formatarPeriodo(e.data_inicio, e.data_fim) },
    { titulo: "Local", valor: (e) => e.local },
    { titulo: "Solicitadas", valor: (e) => e.solicitadas },
    { titulo: "Ativas", valor: (e) => e.ativas },
    { titulo: "Canceladas", valor: (e) => e.canceladas },
    { titulo: "Nº SEI", valor: (e) => e.qtdSei },
  ];

  const colsPresenca: ColunaExport<Participacao>[] = [
    { titulo: "Participante", valor: (p) => p.pessoa_nome },
    { titulo: "Tipo", valor: (p) => ROTULO_TIPO_PESSOA[p.pessoa_tipo] },
    { titulo: "SEI", valor: (p) => p.processo_sei },
    { titulo: "Situação", valor: (p) => (p.situacao === "cancelado" ? "Cancelado" : "Ativo") },
    { titulo: "Assinatura", valor: () => "" },
  ];

  return (
    <div className="space-y-5">
      <AtualizarAoMudar tabelas={["solicitacoes", "cancelamentos", "atendimentos", "eventos"]} />

      <CabecalhoPagina
        titulo="Quantitativo de pessoas"
        descricao={`Análise consolidada de participantes e atendimentos · Exercício ${exercicio} (todos os números vêm direto do banco)`}
        acoes={
          <Select
            value={mesSelecionado ? String(mesSelecionado) : "todos"}
            onValueChange={(v) => definir({ mes: v === "todos" ? null : v })}
          >
            <SelectTrigger size="sm" className="w-40" aria-label="Filtrar por mês">
              <SelectValue placeholder="Ano inteiro" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Ano inteiro ({exercicio})</SelectItem>
              {MESES_CURTOS.map((m, i) => (
                <SelectItem key={m} value={String(i + 1)}>
                  {m}/{exercicio}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {/* Métricas padrão */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Indicador
          titulo="Pessoas solicitadas"
          valor={formatarNumero(pessoasSolicitadas)}
          detalhe={
            anteriorMes ? (
              <span className="inline-flex items-center gap-0.5">
                {atualMes.informacao_academica >= anteriorMes.informacao_academica ? (
                  <ArrowUpRight className="size-3 text-status-entregue" aria-hidden />
                ) : (
                  <ArrowDownRight className="size-3 text-status-cancelada" aria-hidden />
                )}
                {atualMes.rotulo} vs {anteriorMes.rotulo}: {variacaoTexto(atualMes.informacao_academica, anteriorMes.informacao_academica)}
              </span>
            ) : undefined
          }
        />
        <Indicador titulo="Pessoas ativas" valor={formatarNumero(pessoasAtivas)} detalhe="Solicitadas menos canceladas" />
        <Indicador titulo="Pessoas canceladas" valor={formatarNumero(pessoasCanceladas)} />
        <Indicador
          titulo="Taxa de cancelamento"
          valor={`${taxaCancelamento.toFixed(1).replace(".", ",")}%`}
        />
        <Indicador
          titulo="Total de atendimentos"
          valor={formatarNumero(totalAtendimentos)}
          detalhe={
            anteriorMes
              ? `${atualMes.rotulo} vs ${anteriorMes.rotulo}: ${variacaoTexto(atualMes.atendimento_total, anteriorMes.atendimento_total)}`
              : undefined
          }
        />
        <Indicador
          titulo="Média diária (diários)"
          valor={porDiaPublico.diasComLancamento > 0 ? porDiaPublico.mediaDiaria.toFixed(1).replace(".", ",") : "—"}
          detalhe={
            porDiaPublico.pico
              ? `Pico: ${porDiaPublico.pico.total} em ${formatarData(porDiaPublico.pico.data)}`
              : "Sem lançamentos diários"
          }
        />
      </div>

      <Tabs value={abaInicial} onValueChange={(v) => definir({ aba: v })}>
        <TabsList className="nao-imprimir h-auto flex-wrap">
          <TabsTrigger value="mes">Por mês</TabsTrigger>
          <TabsTrigger value="evento">Por evento ({porEvento.length})</TabsTrigger>
          <TabsTrigger value="pessoa">Por pessoa ({porPessoa.length})</TabsTrigger>
          <TabsTrigger value="publico">Por público</TabsTrigger>
          <TabsTrigger value="tipo">Por tipo de pessoa</TabsTrigger>
        </TabsList>

        <TabsContent value="mes" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Evolução mensal — {exercicio}</CardTitle>
                <CardDescription>Informação Acadêmica, Cancelamentos e Atendimentos</CardDescription>
              </div>
              <BotaoExportar nome={`quantitativo-mensal-${exercicio}`} colunas={colsMes} obterLinhas={() => mesesCompletos} />
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mesesCompletos}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="rotulo" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="informacao_academica" name="Inf. Acadêmica" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cancelamento" name="Cancelamento" fill="var(--chart-5)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="atendimento_total" name="Atendimentos" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mês</TableHead>
                  <TableHead className="text-right">Inf. Acadêmica</TableHead>
                  <TableHead className="text-right">Cancelamento</TableHead>
                  <TableHead className="text-right">Reg. Doc.</TableHead>
                  <TableHead className="text-right">Ativ. Educ.</TableHead>
                  <TableHead className="text-right">Análise</TableHead>
                  <TableHead className="text-right">Atend. Ext.</TableHead>
                  <TableHead className="text-right">Atend. Int.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mesesCompletos.map((m) => (
                  <TableRow key={m.mes}>
                    <TableCell className="font-medium">{m.rotulo}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.informacao_academica)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.cancelamento)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.registro_documentacao)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.registro_atividade_educacional)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.analise_documentacao)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.atendimento_externo)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(m.atendimento_interno)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="evento" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <BotaoExportar nome={`quantitativo-eventos-${exercicio}`} colunas={colsEvento} obterLinhas={() => porEvento} />
          </div>
          {porEvento.length === 0 ? (
            <EstadoVazio titulo="Nenhum evento com participantes no período" />
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Evento</TableHead>
                    <TableHead>Datas</TableHead>
                    <TableHead>Cidade / UF</TableHead>
                    <TableHead className="text-right">Solicitadas</TableHead>
                    <TableHead className="text-right">Ativas</TableHead>
                    <TableHead className="text-right">Canceladas</TableHead>
                    <TableHead className="text-right">SEI</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {porEvento.map((e) => (
                    <TableRow key={e.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setEventoDetalheId(e.id)}>
                      <TableCell className="font-medium text-primary">{e.nome}</TableCell>
                      <TableCell className="tabular whitespace-nowrap">{formatarPeriodo(e.data_inicio, e.data_fim)}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{e.local}</TableCell>
                      <TableCell className="tabular text-right font-semibold">{formatarNumero(e.solicitadas)}</TableCell>
                      <TableCell className="tabular text-right text-status-entregue">{formatarNumero(e.ativas)}</TableCell>
                      <TableCell className="tabular text-right text-status-cancelada">{formatarNumero(e.canceladas)}</TableCell>
                      <TableCell className="tabular text-right text-muted-foreground">{formatarNumero(e.qtdSei)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="pessoa" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <BotaoExportar
              nome={`quantitativo-pessoas-${exercicio}`}
              colunas={[
                { titulo: "Pessoa", valor: (p) => p.nome },
                { titulo: "Tipo", valor: (p) => ROTULO_TIPO_PESSOA[p.tipo] },
                { titulo: "Participações", valor: (p) => p.total },
                { titulo: "Ativas", valor: (p) => p.ativas },
                { titulo: "Canceladas", valor: (p) => p.canceladas },
              ]}
              obterLinhas={() => porPessoa}
            />
          </div>
          {porPessoa.length === 0 ? (
            <EstadoVazio titulo="Nenhuma participação no período" />
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pessoa</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Participações</TableHead>
                    <TableHead className="text-right">Ativas</TableHead>
                    <TableHead className="text-right">Canceladas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {porPessoa.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <Link href={`/pessoas?ver=${p.id}`} className="font-medium text-primary hover:underline">
                          {p.nome}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{ROTULO_TIPO_PESSOA[p.tipo]}</Badge>
                      </TableCell>
                      <TableCell className="tabular text-right font-semibold">{formatarNumero(p.total)}</TableCell>
                      <TableCell className="tabular text-right">{formatarNumero(p.ativas)}</TableCell>
                      <TableCell className="tabular text-right text-status-cancelada">{formatarNumero(p.canceladas)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="publico" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Atendimento Externo × Interno por mês</CardTitle>
                <CardDescription>
                  {porDiaPublico.pico
                    ? `Dia de pico (diários): ${formatarData(porDiaPublico.pico.data)} com ${porDiaPublico.pico.total} atendimentos`
                    : "Meses importados estão marcados como consolidados"}
                </CardDescription>
              </div>
              <BotaoExportar
                nome={`atendimentos-publico-${exercicio}`}
                colunas={[
                  { titulo: "Data", valor: (d) => formatarData(d.data) },
                  { titulo: "Externo", valor: (d) => d.externo },
                  { titulo: "Interno", valor: (d) => d.interno },
                  { titulo: "Total", valor: (d) => d.total },
                  { titulo: "Tipo", valor: (d) => (d.consolidado ? "Consolidado" : "Diário") },
                ]}
                obterLinhas={() => porDiaPublico.lista}
              />
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mesesCompletos}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="rotulo" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="atendimento_externo" stackId="a" name="Externo" fill="var(--chart-1)" />
                  <Bar dataKey="atendimento_interno" stackId="a" name="Interno" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Externo</TableHead>
                  <TableHead className="text-right">Interno</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Origem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {porDiaPublico.lista.map((d) => (
                  <TableRow key={d.data}>
                    <TableCell className="tabular">{formatarData(d.data)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(d.externo)}</TableCell>
                    <TableCell className="tabular text-right">{formatarNumero(d.interno)}</TableCell>
                    <TableCell className="tabular text-right font-semibold">{formatarNumero(d.total)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{d.consolidado ? "Total mensal importado" : "Diário"}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="tipo" className="mt-4 space-y-4">
          <div className="flex justify-end">
            <BotaoExportar
              nome={`quantitativo-tipo-pessoa-${exercicio}`}
              colunas={[
                { titulo: "Tipo", valor: (t) => t.rotulo },
                { titulo: "Participações", valor: (t) => t.participacoes },
                { titulo: "Pessoas distintas", valor: (t) => t.pessoasUnicas },
                { titulo: "%", valor: (t) => `${t.percentual.toFixed(1)}%` },
              ]}
              obterLinhas={() => porTipoPessoa}
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Participações por perfil</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={porTipoPessoa} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis type="number" fontSize={12} />
                    <YAxis dataKey="rotulo" type="category" width={140} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="participacoes" name="Participações" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <div className="overflow-x-auto rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo de pessoa</TableHead>
                    <TableHead className="text-right">Participações</TableHead>
                    <TableHead className="text-right">Pessoas únicas</TableHead>
                    <TableHead className="text-right">%</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {porTipoPessoa.map((t) => (
                    <TableRow key={t.tipo}>
                      <TableCell className="font-medium">{t.rotulo}</TableCell>
                      <TableCell className="tabular text-right font-semibold">{formatarNumero(t.participacoes)}</TableCell>
                      <TableCell className="tabular text-right">{formatarNumero(t.pessoasUnicas)}</TableCell>
                      <TableCell className="tabular text-right text-muted-foreground">
                        {t.percentual.toFixed(1).replace(".", ",")}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Drawer de participantes do evento (com lista de presença) */}
      <Sheet open={Boolean(eventoDetalheId)} onOpenChange={(v) => !v && setEventoDetalheId(null)}>
        <SheetContent className="w-full sm:max-w-2xl">
          {eventoDetalheInfo && (
            <>
              <SheetHeader>
                <SheetTitle>{eventoDetalheInfo.nome}</SheetTitle>
                <SheetDescription className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3.5" aria-hidden />
                    {formatarPeriodo(eventoDetalheInfo.data_inicio, eventoDetalheInfo.data_fim)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" aria-hidden />
                    {eventoDetalheInfo.ativas} ativas · {eventoDetalheInfo.canceladas} canceladas
                  </span>
                </SheetDescription>
              </SheetHeader>
              <div className="flex justify-end px-4">
                <BotaoExportar
                  nome={`lista-presenca-${eventoDetalheInfo.nome.slice(0, 30)}`}
                  colunas={colsPresenca}
                  obterLinhas={() => participantesEventoDetalhe}
                />
              </div>
              <ScrollArea className="flex-1 px-4 pb-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Participante</TableHead>
                      <TableHead>SEI</TableHead>
                      <TableHead>Situação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {participantesEventoDetalhe.map((p) => (
                      <TableRow key={p.participante_id}>
                        <TableCell>
                          <Link href={`/pessoas?ver=${p.pessoa_id}`} className="font-medium hover:underline">
                            {p.pessoa_nome}
                          </Link>
                          <p className="text-xs text-muted-foreground">{ROTULO_TIPO_PESSOA[p.pessoa_tipo]}</p>
                        </TableCell>
                        <TableCell className="tabular font-mono text-xs">
                          <Link href={`/processos?sei=${p.processo_sei}`} className="text-primary hover:underline">
                            {p.processo_sei}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={p.situacao === "cancelado" ? "cancelada" : p.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
