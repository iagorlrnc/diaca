"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Check, Minus, Pencil, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Confirmar } from "@/components/comum/confirmar";
import { BotaoExportar } from "@/components/comum/exportar";
import { Paginacao } from "@/components/comum/paginacao";
import { SeletorPessoaUnica, type PessoaOpcao } from "@/components/comum/seletor-pessoa";
import { EstadoVazio } from "@/components/comum/vazio";
import { useSessao } from "@/components/layout/sessao-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarData, hojeISO, MESES_CURTOS } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { formatarNumero, opcoes, ROTULO_CANAL, ROTULO_PUBLICO } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { Atendimento, CanalAtendimento, PublicoAtendimento } from "@/lib/supabase/database.types";
import { pluralizar } from "@/lib/texto";
import { ajustarContadorAtendimento, excluirAtendimentoLogico, salvarAtendimento } from "./actions";
import { atendimentoSchema } from "./schemas";

const COLUNAS_EXPORT: ColunaExport<Atendimento>[] = [
  { titulo: "Data", valor: (a) => formatarData(a.data) },
  { titulo: "Público", valor: (a) => ROTULO_PUBLICO[a.publico] },
  { titulo: "Quantidade", valor: (a) => a.quantidade },
  { titulo: "Canal", valor: (a) => ROTULO_CANAL[a.canal] },
  { titulo: "Assunto", valor: (a) => a.assunto ?? "" },
  { titulo: "Consolidado", valor: (a) => (a.consolidado ? "Total mensal importado" : "Diário") },
  { titulo: "Observações", valor: (a) => a.observacoes ?? "" },
];

function BlocoContadorRapido({
  publico,
  titulo,
  valorInicial,
  totalHoje,
  podeEscrever,
  aoAtualizar,
}: {
  publico: PublicoAtendimento;
  titulo: string;
  valorInicial: number;
  totalHoje: number;
  podeEscrever: boolean;
  aoAtualizar: () => void;
}) {
  const [valor, setValor] = useState(valorInicial);
  const [texto, setTexto] = useState(String(valorInicial));
  const [ocupado, setOcupado] = useState(false);

  const aplicarDelta = async (delta: number) => {
    const proximo = Math.max(0, valor + delta);
    setValor(proximo);
    setTexto(String(proximo));
    setOcupado(true);
    const r = await ajustarContadorAtendimento(publico, { delta });
    setOcupado(false);
    if (!r.ok) {
      toast.error(r.erro);
      setValor(valorInicial);
      setTexto(String(valorInicial));
      return;
    }
    setValor(r.dados);
    setTexto(String(r.dados));
    aoAtualizar();
  };

  const aplicarValor = async () => {
    const n = Math.max(0, Math.floor(Number(texto) || 0));
    if (n === valor) {
      setTexto(String(valor));
      return;
    }
    setValor(n);
    setTexto(String(n));
    setOcupado(true);
    const r = await ajustarContadorAtendimento(publico, { valor: n });
    setOcupado(false);
    if (!r.ok) {
      toast.error(r.erro);
      setValor(valorInicial);
      setTexto(String(valorInicial));
      return;
    }
    setValor(r.dados);
    setTexto(String(r.dados));
    aoAtualizar();
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">{titulo}</CardTitle>
          <span className="tabular text-xs text-muted-foreground">Total do dia: {formatarNumero(totalHoje)}</span>
        </div>
        <CardDescription>Contador rápido presencial de hoje</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            disabled={!podeEscrever || ocupado || valor <= 0}
            onClick={() => void aplicarDelta(-1)}
            aria-label={`Diminuir atendimento ${publico}`}
          >
            <Minus />
          </Button>
          <Input
            type="number"
            min={0}
            className="tabular h-10 text-center text-xl font-semibold"
            disabled={!podeEscrever || ocupado}
            value={texto}
            aria-label={`Quantidade de atendimentos ${publico} hoje`}
            onChange={(e) => setTexto(e.target.value)}
            onBlur={() => void aplicarValor()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void aplicarValor();
              }
            }}
          />
          <Button
            type="button"
            size="icon-lg"
            disabled={!podeEscrever || ocupado}
            onClick={() => void aplicarDelta(1)}
            aria-label={`Somar +1 atendimento ${publico}`}
          >
            <Plus />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

type FormValores = {
  id?: string;
  data: string;
  publico: PublicoAtendimento;
  quantidade: number;
  canal: CanalAtendimento;
  assunto: string;
  pessoa_id: string | null;
  observacoes: string;
};

function DrawerFormAtendimento({
  aberto,
  atendimento,
  mesesConsolidados,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  atendimento: Atendimento | null;
  mesesConsolidados: string[];
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [pessoa, setPessoa] = useState<PessoaOpcao | null>(null);
  const [confirmouConsolidado, setConfirmouConsolidado] = useState(false);

  const form = useForm<FormValores>({
    resolver: zodResolver(atendimentoSchema) as never,
    values: atendimento
      ? {
          id: atendimento.id,
          data: atendimento.data,
          publico: atendimento.publico,
          quantidade: atendimento.quantidade,
          canal: atendimento.canal,
          assunto: atendimento.assunto ?? "",
          pessoa_id: atendimento.pessoa_id,
          observacoes: atendimento.observacoes ?? "",
        }
      : {
          data: hojeISO(),
          publico: "externo",
          quantidade: 1,
          canal: "presencial",
          assunto: "",
          pessoa_id: null,
          observacoes: "",
        },
  });

  const dataEscolhida = form.getValues("data");
  const mesTemConsolidado = !atendimento && mesesConsolidados.includes((dataEscolhida || "").slice(0, 7));

  const enviar = form.handleSubmit(async (valores) => {
    if (mesesConsolidados.includes(valores.data.slice(0, 7)) && !atendimento && !confirmouConsolidado) {
      toast.warning("Este mês possui total mensal importado. Marque a confirmação abaixo para lançar mesmo assim.");
      return;
    }
    const r = await salvarAtendimento({ ...valores, pessoa_id: pessoa?.id ?? valores.pessoa_id });
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(atendimento ? "Atendimento atualizado." : "Atendimento registrado.");
    setConfirmouConsolidado(false);
    aoSalvar();
    aoFechar();
  });

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{atendimento ? "Editar atendimento" : "Lançamento detalhado de atendimento"}</SheetTitle>
          <SheetDescription>Datas retroativas são permitidas; datas futuras, não.</SheetDescription>
        </SheetHeader>
        <form onSubmit={enviar} className="flex min-h-0 flex-1 flex-col">
          <ScrollArea className="flex-1 px-4">
            <div className="space-y-4 pb-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="a-data">Data *</Label>
                  <Input id="a-data" type="date" max={hojeISO()} {...form.register("data")} />
                  {form.formState.errors.data && <p className="text-xs text-destructive">{form.formState.errors.data.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="a-qtd">Quantidade *</Label>
                  <Input
                    id="a-qtd"
                    type="number"
                    min={1}
                    {...form.register("quantidade", { valueAsNumber: true })}
                  />
                  {form.formState.errors.quantidade && (
                    <p className="text-xs text-destructive">{form.formState.errors.quantidade.message}</p>
                  )}
                </div>
              </div>

              {mesTemConsolidado && (
                <div className="space-y-2 rounded-md border border-status-pendente/40 bg-status-pendente-bg/40 p-3 text-xs text-status-pendente">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <p>
                      Este mês já contém um <strong>Total mensal importado</strong>. Lançar atendimentos diários será somado ao
                      total do mês.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={confirmouConsolidado}
                      onChange={(e) => setConfirmouConsolidado(e.target.checked)}
                    />
                    Confirmo que desejo lançar neste mês consolidado
                  </label>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="a-pub">Público *</Label>
                  <Controller
                    control={form.control}
                    name="publico"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="a-pub">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="interno">Interno</SelectItem>
                          <SelectItem value="externo">Externo</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="a-canal">Canal *</Label>
                  <Controller
                    control={form.control}
                    name="canal"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="a-canal">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {opcoes(ROTULO_CANAL).map((o) => (
                            <SelectItem key={o.valor} value={o.valor}>
                              {o.rotulo}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="a-assunto">Assunto</Label>
                <Input id="a-assunto" placeholder="Ex.: Emissão de certificado, orientação SEI…" {...form.register("assunto")} />
              </div>

              <div className="space-y-1.5">
                <Label>Pessoa atendida (opcional)</Label>
                <SeletorPessoaUnica valor={pessoa} aoMudar={setPessoa} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="a-obs">Observações</Label>
                <Textarea id="a-obs" rows={2} {...form.register("observacoes")} />
              </div>
            </div>
          </ScrollArea>
          <SheetFooter className="border-t sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Salvando…" : "Salvar"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function AtendimentosView({
  itens,
  total,
  pagina,
  porPagina,
  exercicio,
  hoje,
  contadorRapido,
  subtotais,
  mesesConsolidados,
  abrirNovo,
  filtros,
}: {
  itens: Atendimento[];
  total: number;
  pagina: number;
  porPagina: number;
  exercicio: number;
  hoje: string;
  contadorRapido: { interno: number; externo: number; totalHojeInterno: number; totalHojeExterno: number };
  subtotais: {
    semana: { interno: number; externo: number };
    mesAtual: { interno: number; externo: number };
    periodo: { interno: number; externo: number };
  };
  mesesConsolidados: string[];
  abrirNovo: boolean;
  filtros: { mes: string; publico: string; canal: string; de: string; ate: string };
}) {
  const router = useRouter();
  const { pode } = useSessao();
  const { definir } = useParametrosUrl();
  const [formAberto, setFormAberto] = useState(abrirNovo && pode("escrever"));
  const [editando, setEditando] = useState<Atendimento | null>(null);
  const [inlineId, setInlineId] = useState<string | null>(null);
  const [inlineQtd, setInlineQtd] = useState(1);
  const [inlineAssunto, setInlineAssunto] = useState("");
  const [inlineCanal, setInlineCanal] = useState<CanalAtendimento>("presencial");

  const recarregar = () => router.refresh();

  const obterExport = async () => {
    const supabase = createClient();
    let q = supabase
      .from("atendimentos")
      .select("*")
      .is("deleted_at", null)
      .gte("data", `${exercicio}-01-01`)
      .lte("data", `${exercicio}-12-31`)
      .order("data", { ascending: false })
      .limit(5000);
    if (filtros.publico) q = q.eq("publico", filtros.publico as PublicoAtendimento);
    if (filtros.canal) q = q.eq("canal", filtros.canal as CanalAtendimento);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  };

  return (
    <div className="space-y-4">
      <AtualizarAoMudar tabelas={["atendimentos"]} />

      <CabecalhoPagina
        titulo="Atendimentos"
        descricao={`Quantitativo de pessoas atendidas (interno e externo) · Hoje: ${formatarData(hoje)}`}
        acoes={
          <>
            <BotaoExportar nome={`atendimentos-${exercicio}`} colunas={COLUNAS_EXPORT} obterLinhas={obterExport} />
            {pode("escrever") && (
              <Button
                size="sm"
                onClick={() => {
                  setEditando(null);
                  setFormAberto(true);
                }}
              >
                <Plus aria-hidden /> Lançamento detalhado
              </Button>
            )}
          </>
        }
      />

      {/* Contador rápido do dia */}
      <div className="nao-imprimir grid gap-3 md:grid-cols-2">
        <BlocoContadorRapido
          key={`int-${contadorRapido.interno}`}
          publico="interno"
          titulo="Atendimento Interno"
          valorInicial={contadorRapido.interno}
          totalHoje={contadorRapido.totalHojeInterno}
          podeEscrever={pode("escrever")}
          aoAtualizar={recarregar}
        />
        <BlocoContadorRapido
          key={`ext-${contadorRapido.externo}`}
          publico="externo"
          titulo="Atendimento Externo"
          valorInicial={contadorRapido.externo}
          totalHoje={contadorRapido.totalHojeExterno}
          podeEscrever={pode("escrever")}
          aoAtualizar={recarregar}
        />
      </div>

      {/* Subtotais diário, semanal, mensal e do período filtrado */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-card p-3 text-sm">
          <p className="text-xs text-muted-foreground">Semana atual</p>
          <p className="tabular text-xl font-semibold">
            {formatarNumero(subtotais.semana.interno + subtotais.semana.externo)}
          </p>
          <p className="tabular text-xs text-muted-foreground">
            Externo {formatarNumero(subtotais.semana.externo)} · Interno {formatarNumero(subtotais.semana.interno)}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-3 text-sm">
          <p className="text-xs text-muted-foreground">Mês corrente</p>
          <p className="tabular text-xl font-semibold">
            {formatarNumero(subtotais.mesAtual.interno + subtotais.mesAtual.externo)}
          </p>
          <p className="tabular text-xs text-muted-foreground">
            Externo {formatarNumero(subtotais.mesAtual.externo)} · Interno {formatarNumero(subtotais.mesAtual.interno)}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-3 text-sm">
          <p className="text-xs text-muted-foreground">Total do filtro ({exercicio})</p>
          <p className="tabular text-xl font-semibold">
            {formatarNumero(subtotais.periodo.interno + subtotais.periodo.externo)}
          </p>
          <p className="tabular text-xs text-muted-foreground">
            Externo {formatarNumero(subtotais.periodo.externo)} · Interno {formatarNumero(subtotais.periodo.interno)}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="nao-imprimir flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <Select value={filtros.mes || "todos"} onValueChange={(v) => definir({ mes: v, de: null, ate: null })}>
          <SelectTrigger size="sm" className="w-32" aria-label="Mês">
            <SelectValue placeholder="Mês" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos meses</SelectItem>
            {MESES_CURTOS.map((m, i) => (
              <SelectItem key={m} value={String(i + 1)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtros.publico || "todos"} onValueChange={(v) => definir({ publico: v })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Público">
            <SelectValue placeholder="Público" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos públicos</SelectItem>
            <SelectItem value="interno">Interno</SelectItem>
            <SelectItem value="externo">Externo</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filtros.canal || "todos"} onValueChange={(v) => definir({ canal: v })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Canal">
            <SelectValue placeholder="Canal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos canais</SelectItem>
            {opcoes(ROTULO_CANAL).map((o) => (
              <SelectItem key={o.valor} value={o.valor}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1.5 text-xs">
          <Input
            type="date"
            className="h-8 w-36"
            value={filtros.de}
            onChange={(e) => definir({ de: e.target.value, mes: null })}
            aria-label="Data inicial"
          />
          <span className="text-muted-foreground">a</span>
          <Input
            type="date"
            className="h-8 w-36"
            value={filtros.ate}
            onChange={(e) => definir({ ate: e.target.value, mes: null })}
            aria-label="Data final"
          />
        </div>
        {(filtros.mes || filtros.publico || filtros.canal || filtros.de || filtros.ate) && (
          <Button variant="ghost" size="sm" onClick={() => definir({ mes: null, publico: null, canal: null, de: null, ate: null })}>
            Limpar
          </Button>
        )}
      </div>

      {itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum atendimento registrado neste período" />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Público</TableHead>
                <TableHead className="text-right">Quantidade</TableHead>
                <TableHead>Canal</TableHead>
                <TableHead>Assunto / Origem</TableHead>
                <TableHead className="nao-imprimir w-24 text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map((a) => {
                const editandoLinha = inlineId === a.id;
                return (
                  <TableRow key={a.id}>
                    <TableCell className="tabular whitespace-nowrap">{formatarData(a.data)}</TableCell>
                    <TableCell>
                      <Badge variant={a.publico === "externo" ? "default" : "secondary"}>{ROTULO_PUBLICO[a.publico]}</Badge>
                    </TableCell>
                    <TableCell className="tabular text-right font-semibold">
                      {editandoLinha ? (
                        <Input
                          type="number"
                          min={1}
                          className="ml-auto h-7 w-20 text-right"
                          value={inlineQtd}
                          onChange={(e) => setInlineQtd(Math.max(1, Number(e.target.value) || 1))}
                        />
                      ) : (
                        formatarNumero(a.quantidade)
                      )}
                    </TableCell>
                    <TableCell>
                      {editandoLinha ? (
                        <Select value={inlineCanal} onValueChange={(v) => setInlineCanal(v as CanalAtendimento)}>
                          <SelectTrigger size="sm" className="h-7 w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {opcoes(ROTULO_CANAL).map((o) => (
                              <SelectItem key={o.valor} value={o.valor}>
                                {o.rotulo}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-xs">{ROTULO_CANAL[a.canal]}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {editandoLinha ? (
                        <Input
                          className="h-7 text-xs"
                          value={inlineAssunto}
                          onChange={(e) => setInlineAssunto(e.target.value)}
                          placeholder="Assunto"
                        />
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm">{a.assunto || (a.consolidado ? "" : "Atendimento rápido")}</span>
                          {a.consolidado && <Badge variant="outline">Total mensal importado</Badge>}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="nao-imprimir text-right">
                      {pode("escrever") &&
                        (editandoLinha ? (
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon-xs"
                              variant="default"
                              aria-label="Salvar edição"
                              onClick={async () => {
                                const r = await salvarAtendimento({
                                  id: a.id,
                                  data: a.data,
                                  publico: a.publico,
                                  quantidade: inlineQtd,
                                  canal: inlineCanal,
                                  assunto: inlineAssunto || null,
                                  pessoa_id: a.pessoa_id,
                                  observacoes: a.observacoes,
                                });
                                if (!r.ok) toast.error(r.erro);
                                else {
                                  toast.success("Atendimento atualizado.");
                                  setInlineId(null);
                                  recarregar();
                                }
                              }}
                            >
                              <Check />
                            </Button>
                            <Button size="icon-xs" variant="ghost" aria-label="Cancelar" onClick={() => setInlineId(null)}>
                              <X />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label="Editar atendimento"
                              onClick={() => {
                                setInlineId(a.id);
                                setInlineQtd(a.quantidade);
                                setInlineCanal(a.canal);
                                setInlineAssunto(a.assunto ?? "");
                              }}
                            >
                              <Pencil />
                            </Button>
                            <Confirmar
                              titulo="Excluir atendimento"
                              descricao={`Excluir o lançamento de ${a.quantidade} atendimento(s) em ${formatarData(a.data)}?`}
                              textoConfirmar="Excluir"
                              aoConfirmar={async () => {
                                const r = await excluirAtendimentoLogico(a.id);
                                if (!r.ok) toast.error(r.erro);
                                else {
                                  toast.success("Atendimento excluído.");
                                  recarregar();
                                }
                              }}
                              gatilho={
                                <Button size="icon-xs" variant="ghost" className="text-destructive" aria-label="Excluir atendimento">
                                  <Trash2 />
                                </Button>
                              }
                            />
                          </div>
                        ))}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Paginacao
        total={total}
        pagina={pagina}
        porPagina={porPagina}
        resumo={
          <>
            {pluralizar(total, "lançamento", "lançamentos")} ·{" "}
            <strong>{pluralizar(subtotais.periodo.interno + subtotais.periodo.externo, "pessoa atendida", "pessoas atendidas")}</strong>
          </>
        }
      />

      <DrawerFormAtendimento
        aberto={formAberto}
        atendimento={editando}
        mesesConsolidados={mesesConsolidados}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
          if (abrirNovo) definir({ novo: null }, { manterPagina: true });
        }}
        aoSalvar={recarregar}
      />
    </div>
  );
}
