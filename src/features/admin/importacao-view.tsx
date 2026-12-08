"use client";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, FileSpreadsheet, GitMerge, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { InputSei } from "@/components/comum/input-sei";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { AnaliseImportacao, DecisoesRevisao, PlanilhaBruta } from "@/features/importacao/tipos";
import { formatarNumero } from "@/lib/rotulos";
import { seiValido } from "@/lib/sei";
import { analisarArquivoImportacao, confirmarImportacaoPlanilha, reanalisarComDecisoes } from "./importacao-actions";

type ResultadoFinal = {
  pessoas: number;
  eventos: number;
  solicitacoes: number;
  cancelamentos: number;
  atendimentos: number;
};

const PASSOS = ["1. Envio", "2. Pré-análise", "3. Revisão", "4. Confirmação"];

export function ImportacaoView({ anoPadrao }: { anoPadrao: number }) {
  const [passo, setPasso] = useState<1 | 2 | 3 | 4>(1);
  const [ano, setAno] = useState(anoPadrao || 2026);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [bruta, setBruta] = useState<PlanilhaBruta | null>(null);
  const [analise, setAnalise] = useState<AnaliseImportacao | null>(null);
  const [decisoes, setDecisoes] = useState<DecisoesRevisao>({ statusSemColunaM: "inferir" });
  const [mostrarInfo, setMostrarInfo] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoFinal | null>(null);

  const enviarParaAnalise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arquivo) {
      toast.error("Selecione o arquivo .xlsx da planilha DIACA.");
      return;
    }
    setOcupado(true);
    const fd = new FormData();
    fd.set("arquivo", arquivo);
    fd.set("ano", String(ano));
    const r = await analisarArquivoImportacao(fd);
    setOcupado(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    setBruta(r.dados.bruta);
    setAnalise(r.dados.analise);
    setDecisoes({ statusSemColunaM: "inferir" });
    setResultado(null);
    setPasso(2);
    toast.success("Planilha analisada em modo simulação. Nada foi gravado ainda.");
  };

  const aplicarDecisoes = async (proximas: DecisoesRevisao) => {
    setDecisoes(proximas);
    if (!bruta) return;
    setOcupado(true);
    const r = await reanalisarComDecisoes(bruta, ano, proximas);
    setOcupado(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    setAnalise(r.dados);
  };

  const confirmar = async () => {
    if (!analise) return;
    setOcupado(true);
    const r = await confirmarImportacaoPlanilha(analise.plano, justificativa || null);
    setOcupado(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    setResultado(r.dados);
    toast.success("Importação concluída em transação única.");
  };

  const pendenciasRevisar = (analise?.pendencias ?? []).filter((p) => p.gravidade === "revisar");
  const pendenciasVisiveis = mostrarInfo ? analise?.pendencias ?? [] : pendenciasRevisar;
  const temDiferenca = (analise?.comparacao ?? []).some((c) => !c.ok);

  return (
    <div className="space-y-5">
      <CabecalhoPagina
        titulo="Importar planilha DIACA"
        descricao="Importação assistida em 4 passos com simulação prévia, fila de revisão, conferência da Consolidação e proteção contra reimportação."
      />

      {/* Indicador de passos */}
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PASSOS.map((titulo, idx) => {
          const num = idx + 1;
          const atual = passo === num;
          const concluido = passo > num || Boolean(resultado);
          return (
            <li
              key={titulo}
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                atual
                  ? "border-primary bg-primary/10 text-primary"
                  : concluido
                    ? "border-status-entregue/40 bg-status-entregue-bg/40 text-status-entregue"
                    : "bg-card text-muted-foreground"
              }`}
            >
              {titulo}
            </li>
          );
        })}
      </ol>

      {/* PASSO 1: ENVIO */}
      {passo === 1 && (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Upload className="size-4" aria-hidden /> Enviar planilha (.xlsx)
            </CardTitle>
            <CardDescription>
              A leitura é feita no servidor em modo simulação. Nenhum dado é gravado antes do passo 4.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={enviarParaAnalise} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="imp-ano">Ano da planilha *</Label>
                <Input
                  id="imp-ano"
                  type="number"
                  min={2020}
                  max={2100}
                  className="w-32"
                  value={ano}
                  onChange={(e) => setAno(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="imp-arq">Arquivo Excel (.xlsx) *</Label>
                <Input
                  id="imp-arq"
                  type="file"
                  accept=".xlsx"
                  onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Espera abas mensais JAN a DEZ (linhas 8 a 250) e opcionalmente a aba Consolidação para conferência.
                </p>
              </div>
              <Button type="submit" disabled={ocupado || !arquivo}>
                <FileSpreadsheet aria-hidden /> {ocupado ? "Analisando planilha…" : "Simular e analisar"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* PASSO 2: PRÉ-ANÁLISE */}
      {passo === 2 && analise && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Solicitações / Registros</CardDescription>
                <CardTitle className="tabular text-2xl">{formatarNumero(analise.plano.solicitacoes.length)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Cancelamentos</CardDescription>
                <CardTitle className="tabular text-2xl">{formatarNumero(analise.plano.cancelamentos.length)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Atendimentos</CardDescription>
                <CardTitle className="tabular text-2xl">{formatarNumero(analise.plano.atendimentos.length)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Pessoas novas</CardDescription>
                <CardTitle className="tabular text-2xl">{formatarNumero(analise.plano.pessoas.length)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Eventos novos</CardDescription>
                <CardTitle className="tabular text-2xl">{formatarNumero(analise.plano.eventos.length)}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Aba</TableHead>
                  <TableHead className="text-right">Linhas lidas</TableHead>
                  <TableHead className="text-right">Reg. únicos</TableHead>
                  <TableHead className="text-right">Solicitações</TableHead>
                  <TableHead className="text-right">Registros G/H/I</TableHead>
                  <TableHead className="text-right">Cancelamentos</TableHead>
                  <TableHead className="text-right">Atendimentos</TableHead>
                  <TableHead className="text-right">Pessoas</TableHead>
                  <TableHead className="text-right">Eventos</TableHead>
                  <TableHead className="text-right">Alertas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analise.abas.map((a) => (
                  <TableRow key={a.aba}>
                    <TableCell className="font-medium">{a.aba}</TableCell>
                    <TableCell className="tabular text-right">{a.linhasLidas}</TableCell>
                    <TableCell className="tabular text-right">{a.registrosUnicos}</TableCell>
                    <TableCell className="tabular text-right">{a.solicitacoes}</TableCell>
                    <TableCell className="tabular text-right">{a.registros}</TableCell>
                    <TableCell className="tabular text-right">{a.cancelamentos}</TableCell>
                    <TableCell className="tabular text-right">{a.atendimentos}</TableCell>
                    <TableCell className="tabular text-right">{a.pessoasNovas}</TableCell>
                    <TableCell className="tabular text-right">{a.eventosNovos}</TableCell>
                    <TableCell className="tabular text-right">
                      {a.alertas > 0 ? <Badge variant="secondary">{a.alertas}</Badge> : "0"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setPasso(1)}>
              <ChevronLeft aria-hidden /> Trocar arquivo
            </Button>
            <Button onClick={() => setPasso(3)}>
              Ir para Revisão ({pendenciasRevisar.length} item(ns)) <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      )}

      {/* PASSO 3: REVISÃO */}
      {passo === 3 && analise && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Status das abas sem coluna M</CardTitle>
              <CardDescription>Somente MAR traz a coluna STATUS preenchida na planilha original.</CardDescription>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={decisoes.statusSemColunaM ?? "inferir"}
                onValueChange={(v) =>
                  void aplicarDecisoes({
                    ...decisoes,
                    statusSemColunaM: v as DecisoesRevisao["statusSemColunaM"],
                  })
                }
                className="flex flex-wrap gap-4"
              >
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="inferir" />
                  Inferir automaticamente (Entregue para meses anteriores, Pendente para o mês atual)
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="entregue" />
                  Marcar todas como Entregue
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="pendente" />
                  Marcar todas como Pendente
                </label>
              </RadioGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
              <div>
                <CardTitle className="text-base">Fila de revisão ({pendenciasRevisar.length} para revisar)</CardTitle>
                <CardDescription>
                  Funda pessoas ou eventos parecidos, corrija SEI inválidos e confira os avisos antes de confirmar.
                </CardDescription>
              </div>
              <Button variant="outline" size="xs" onClick={() => setMostrarInfo((v) => !v)}>
                {mostrarInfo ? "Ocultar informativos" : `Mostrar todos (${analise.pendencias.length})`}
              </Button>
            </CardHeader>
            <CardContent>
              {pendenciasVisiveis.length === 0 ? (
                <p className="text-sm text-status-entregue">Nenhuma pendência pendente de ação nesta fila.</p>
              ) : (
                <ScrollArea className="max-h-96 pr-2">
                  <ul className="divide-y text-sm">
                    {pendenciasVisiveis.map((p) => {
                      const manter = String(p.dados?.manter ?? "");
                      const remover = String(p.dados?.remover ?? "");
                      const origem = String(p.dados?.origem ?? "");
                      const seiDigitado = decisoes.seiCorrigido?.[origem] ?? "";
                      return (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={p.gravidade === "revisar" ? "secondary" : "outline"}>{p.tipo}</Badge>
                              {p.aba && (
                                <span className="text-xs text-muted-foreground">
                                  {p.aba}
                                  {p.linha ? ` · linha ${p.linha}` : ""}
                                </span>
                              )}
                            </div>
                            <p className="mt-1">{p.mensagem}</p>
                          </div>

                          {p.tipo === "pessoa_similar" && manter && remover && (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={ocupado}
                              onClick={() =>
                                void aplicarDecisoes({
                                  ...decisoes,
                                  fundirPessoas: { ...(decisoes.fundirPessoas ?? {}), [remover]: manter },
                                })
                              }
                            >
                              <GitMerge aria-hidden /> Fundir pessoas
                            </Button>
                          )}

                          {p.tipo === "evento_similar" && manter && remover && (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={ocupado}
                              onClick={() =>
                                void aplicarDecisoes({
                                  ...decisoes,
                                  fundirEventos: { ...(decisoes.fundirEventos ?? {}), [remover]: manter },
                                })
                              }
                            >
                              <GitMerge aria-hidden /> Fundir eventos
                            </Button>
                          )}

                          {p.tipo === "sei_invalido" && origem && (
                            <div className="flex items-center gap-1.5">
                              <div className="w-32">
                                <InputSei
                                  value={seiDigitado}
                                  onChange={(v) =>
                                    setDecisoes((d) => ({
                                      ...d,
                                      seiCorrigido: { ...(d.seiCorrigido ?? {}), [origem]: v },
                                    }))
                                  }
                                />
                              </div>
                              <Button
                                size="xs"
                                disabled={ocupado || !seiValido(seiDigitado)}
                                onClick={() => void aplicarDecisoes(decisoes)}
                              >
                                Aplicar
                              </Button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </ScrollArea>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setPasso(2)}>
              <ChevronLeft aria-hidden /> Voltar à pré-análise
            </Button>
            <Button onClick={() => setPasso(4)} disabled={ocupado}>
              Conferir Consolidação <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      )}

      {/* PASSO 4: CONFIRMAÇÃO E CONFERÊNCIA MÊS A MÊS */}
      {passo === 4 && analise && (
        <div className="space-y-4">
          {resultado ? (
            <Card className="border-status-entregue/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-status-entregue">
                  <CheckCircle2 className="size-5" aria-hidden /> Importação concluída com sucesso
                </CardTitle>
                <CardDescription>Todos os registros foram gravados em transação única e auditados.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="grid gap-3 text-sm sm:grid-cols-5">
                  <div className="rounded-md border p-3">
                    <dt className="text-xs text-muted-foreground">Pessoas</dt>
                    <dd className="tabular text-xl font-semibold">{formatarNumero(resultado.pessoas)}</dd>
                  </div>
                  <div className="rounded-md border p-3">
                    <dt className="text-xs text-muted-foreground">Eventos</dt>
                    <dd className="tabular text-xl font-semibold">{formatarNumero(resultado.eventos)}</dd>
                  </div>
                  <div className="rounded-md border p-3">
                    <dt className="text-xs text-muted-foreground">Solicitações</dt>
                    <dd className="tabular text-xl font-semibold">{formatarNumero(resultado.solicitacoes)}</dd>
                  </div>
                  <div className="rounded-md border p-3">
                    <dt className="text-xs text-muted-foreground">Cancelamentos</dt>
                    <dd className="tabular text-xl font-semibold">{formatarNumero(resultado.cancelamentos)}</dd>
                  </div>
                  <div className="rounded-md border p-3">
                    <dt className="text-xs text-muted-foreground">Atendimentos</dt>
                    <dd className="tabular text-xl font-semibold">{formatarNumero(resultado.atendimentos)}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href="/consolidacao">Ver Consolidação</Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/calendario">Abrir Calendário</Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/painel">Ir para o Painel</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mês</TableHead>
                      <TableHead className="text-right">IA (planilha → sist.)</TableHead>
                      <TableHead className="text-right">Canc. (plan. → sist.)</TableHead>
                      <TableHead className="text-right">Ext. (plan. → sist.)</TableHead>
                      <TableHead className="text-right">Int. (plan. → sist.)</TableHead>
                      <TableHead className="text-right">G / H / I (sist.)</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analise.comparacao.map((c) => (
                      <TableRow key={c.mes} className={!c.ok ? "bg-status-pendente-bg/35" : ""}>
                        <TableCell className="font-medium">{c.rotulo}</TableCell>
                        <TableCell className="tabular text-right text-xs">
                          {c.esperado.informacao_academica} → <strong>{c.calculado.informacao_academica}</strong>
                        </TableCell>
                        <TableCell className="tabular text-right text-xs">
                          {c.esperado.cancelamento} → <strong>{c.calculado.cancelamento}</strong>
                        </TableCell>
                        <TableCell className="tabular text-right text-xs">
                          {c.esperado.atendimento_externo} → <strong>{c.calculado.atendimento_externo}</strong>
                        </TableCell>
                        <TableCell className="tabular text-right text-xs">
                          {c.esperado.atendimento_interno} → <strong>{c.calculado.atendimento_interno}</strong>
                        </TableCell>
                        <TableCell className="tabular text-right text-xs text-muted-foreground">
                          {c.calculado.registro_documentacao} / {c.calculado.registro_atividade_educacional} /{" "}
                          {c.calculado.analise_documentacao}
                        </TableCell>
                        <TableCell>
                          {c.ok ? (
                            <span className="inline-flex items-center gap-1 text-xs text-status-entregue">
                              <CheckCircle2 className="size-3.5" aria-hidden /> Confere
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-status-pendente">
                              <AlertTriangle className="size-3.5" aria-hidden /> Diferença
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-primary/10 font-bold">
                      <TableCell>TOTAL</TableCell>
                      <TableCell className="tabular text-right">
                        {analise.totais.esperado.informacao_academica} → {analise.totais.calculado.informacao_academica}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {analise.totais.esperado.cancelamento} → {analise.totais.calculado.cancelamento}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {analise.totais.esperado.atendimento_externo} → {analise.totais.calculado.atendimento_externo}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {analise.totais.esperado.atendimento_interno} → {analise.totais.calculado.atendimento_interno}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {analise.totais.calculado.registro_documentacao} /{" "}
                        {analise.totais.calculado.registro_atividade_educacional} /{" "}
                        {analise.totais.calculado.analise_documentacao}
                      </TableCell>
                      <TableCell>
                        {!temDiferenca ? "100% igual" : "Requer justificativa"}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {temDiferenca && (
                <div className="space-y-2 rounded-lg border border-status-pendente/50 bg-status-pendente-bg/35 p-4">
                  <Label htmlFor="imp-just" className="text-status-pendente">
                    Justificativa obrigatória para diferenças encontradas (gravada na auditoria) *
                  </Label>
                  <Textarea
                    id="imp-just"
                    rows={3}
                    placeholder="Explique o motivo das divergências entre os totais da planilha e o cálculo do sistema…"
                    value={justificativa}
                    onChange={(e) => setJustificativa(e.target.value)}
                  />
                </div>
              )}

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setPasso(3)}>
                  <ChevronLeft aria-hidden /> Voltar à revisão
                </Button>
                <Button
                  disabled={ocupado || (temDiferenca && justificativa.trim().length < 10)}
                  onClick={confirmar}
                >
                  {ocupado ? "Importando no banco…" : "Confirmar e importar definitivamente"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
