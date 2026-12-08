"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Ban,
  Calendar,
  ExternalLink,
  GitMerge,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Confirmar } from "@/components/comum/confirmar";
import { BotaoExportar } from "@/components/comum/exportar";
import { AbaHistorico } from "@/components/comum/historico";
import { Paginacao } from "@/components/comum/paginacao";
import { SeletorEvento, type EventoOpcao } from "@/components/comum/seletor-evento";
import { StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { useSessao } from "@/components/layout/sessao-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { PainelAnexos } from "@/features/anexos/painel-anexos";
import { UFS } from "@/features/importacao/eventos";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarPeriodo, hojeISO } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { opcoes, ROTULO_MODALIDADE, ROTULO_TIPO_EVENTO, ROTULO_TIPO_PESSOA } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { EventoResumo, ModalidadeEvento, Participacao, TipoEvento } from "@/lib/supabase/database.types";
import { pluralizar, termoBusca } from "@/lib/texto";
import { cancelarEventoInteiro, excluirEventoDefinitivo, fundirEventos, reativarEvento, salvarEvento } from "./actions";
import { eventoSchema } from "./schemas";

type ParSimilar = { evento_a: string; nome_a: string; evento_b: string; nome_b: string; similaridade: number };
type Motivo = { id: number; nome: string };

const COLUNAS_EXPORT: ColunaExport<EventoResumo>[] = [
  { titulo: "Evento", valor: (e) => e.nome },
  { titulo: "Tipo", valor: (e) => ROTULO_TIPO_EVENTO[e.tipo] },
  { titulo: "Modalidade", valor: (e) => ROTULO_MODALIDADE[e.modalidade] },
  { titulo: "Período", valor: (e) => formatarPeriodo(e.data_inicio, e.data_fim) },
  { titulo: "Cidade", valor: (e) => e.cidade },
  { titulo: "UF", valor: (e) => e.uf },
  { titulo: "País", valor: (e) => e.pais },
  { titulo: "Sem custo", valor: (e) => (e.sem_custo ? "Sim" : "Não") },
  { titulo: "Solicitações", valor: (e) => e.qtd_solicitacoes },
  { titulo: "Pessoas ativas", valor: (e) => e.pessoas_ativas },
  { titulo: "Pessoas canceladas", valor: (e) => e.pessoas_canceladas },
  { titulo: "Situação", valor: (e) => (e.cancelado ? "Cancelado" : "Ativo") },
];

const COLUNAS_PRESENCA: ColunaExport<Participacao>[] = [
  { titulo: "Participante", valor: (p) => p.pessoa_nome },
  { titulo: "Tipo", valor: (p) => ROTULO_TIPO_PESSOA[p.pessoa_tipo] },
  { titulo: "Processo SEI", valor: (p) => p.processo_sei },
  { titulo: "Situação", valor: (p) => (p.situacao === "cancelado" ? "Cancelado" : "Ativo") },
  { titulo: "Assinatura", valor: () => "" },
];

function localTexto(e: { cidade: string | null; uf: string | null; pais: string }) {
  const base = [e.cidade, e.uf].filter(Boolean).join("/");
  if (e.pais && e.pais !== "Brasil") return base ? `${base} (${e.pais})` : e.pais;
  return base || "—";
}

type FormValores = {
  id?: string;
  nome: string;
  tipo: TipoEvento;
  modalidade: ModalidadeEvento;
  organizador: string;
  cidade: string;
  uf: string;
  pais: string;
  data_inicio: string;
  data_fim: string;
  sem_custo: boolean;
  vagas: number | null;
  link: string;
  descricao: string;
};

function DrawerFormularioEvento({
  aberto,
  evento,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  evento: EventoResumo | null;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const form = useForm<FormValores>({
    resolver: zodResolver(eventoSchema) as never,
    values: evento
      ? {
          id: evento.id,
          nome: evento.nome,
          tipo: evento.tipo,
          modalidade: evento.modalidade,
          organizador: evento.organizador ?? "",
          cidade: evento.cidade ?? "",
          uf: evento.uf ?? "",
          pais: evento.pais || "Brasil",
          data_inicio: evento.data_inicio ?? "",
          data_fim: evento.data_fim ?? "",
          sem_custo: evento.sem_custo,
          vagas: evento.vagas,
          link: evento.link ?? "",
          descricao: evento.descricao ?? "",
        }
      : {
          nome: "",
          tipo: "congresso",
          modalidade: "presencial",
          organizador: "",
          cidade: "",
          uf: "",
          pais: "Brasil",
          data_inicio: "",
          data_fim: "",
          sem_custo: false,
          vagas: null,
          link: "",
          descricao: "",
        },
  });

  const enviar = form.handleSubmit(async (valores) => {
    const r = await salvarEvento(valores);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(evento ? "Evento atualizado." : "Evento cadastrado.");
    if (r.dados.conflitos.length > 0) {
      const primeiro = r.dados.conflitos[0];
      toast.warning(
        `Atenção: ${pluralizar(r.dados.conflitos.length, "conflito de agenda", "conflitos de agenda")} detectado(s) (ex.: ${primeiro.pessoa_nome} em "${primeiro.evento_nome}").`,
        { duration: 8000 },
      );
    }
    aoSalvar();
    aoFechar();
  });

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{evento ? "Editar evento" : "Novo evento"}</SheetTitle>
          <SheetDescription>Congressos, cursos, seminários e atividades educacionais.</SheetDescription>
        </SheetHeader>
        <form
          onSubmit={enviar}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void enviar();
            }
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <ScrollArea className="flex-1 px-4">
            <div className="space-y-4 pb-4">
              <div className="space-y-1.5">
                <Label htmlFor="ev-nome">Nome do evento *</Label>
                <Input id="ev-nome" {...form.register("nome")} autoFocus />
                {form.formState.errors.nome && <p className="text-xs text-destructive">{form.formState.errors.nome.message}</p>}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-tipo">Tipo</Label>
                  <Controller
                    control={form.control}
                    name="tipo"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="ev-tipo">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {opcoes(ROTULO_TIPO_EVENTO).map((o) => (
                            <SelectItem key={o.valor} value={o.valor}>
                              {o.rotulo}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-mod">Modalidade</Label>
                  <Controller
                    control={form.control}
                    name="modalidade"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="ev-mod">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {opcoes(ROTULO_MODALIDADE).map((o) => (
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

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-inicio">Data de início</Label>
                  <Input id="ev-inicio" type="date" {...form.register("data_inicio")} />
                  <p className="text-xs text-muted-foreground">Deixe vazio se a data ainda estiver a definir.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-fim">Data de término</Label>
                  <Input id="ev-fim" type="date" {...form.register("data_fim")} />
                  {form.formState.errors.data_fim && (
                    <p className="text-xs text-destructive">{form.formState.errors.data_fim.message}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-6">
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor="ev-cidade">Cidade</Label>
                  <Input id="ev-cidade" {...form.register("cidade")} />
                </div>
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="ev-uf">UF</Label>
                  <Controller
                    control={form.control}
                    name="uf"
                    render={({ field }) => (
                      <Select value={field.value || "_"} onValueChange={(v) => field.onChange(v === "_" ? "" : v)}>
                        <SelectTrigger id="ev-uf">
                          <SelectValue placeholder="—" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="_">—</SelectItem>
                          {UFS.map((u) => (
                            <SelectItem key={u} value={u}>
                              {u}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ev-pais">País</Label>
                  <Input id="ev-pais" {...form.register("pais")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-org">Organizador</Label>
                  <Input id="ev-org" {...form.register("organizador")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-vagas">Vagas</Label>
                  <Input
                    id="ev-vagas"
                    type="number"
                    min={0}
                    {...form.register("vagas", { setValueAs: (v) => (v === "" || v === null ? null : Number(v)) })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ev-link">Link do evento</Label>
                <Input id="ev-link" type="url" placeholder="https://…" {...form.register("link")} />
                {form.formState.errors.link && <p className="text-xs text-destructive">{form.formState.errors.link.message}</p>}
              </div>

              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label htmlFor="ev-custo">Sem custo para o órgão</Label>
                  <p className="text-xs text-muted-foreground">Inscrição gratuita ou sem ônus.</p>
                </div>
                <Controller
                  control={form.control}
                  name="sem_custo"
                  render={({ field }) => <Switch id="ev-custo" checked={field.value} onCheckedChange={field.onChange} />}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ev-desc">Descrição</Label>
                <Textarea id="ev-desc" rows={3} {...form.register("descricao")} />
              </div>
            </div>
          </ScrollArea>
          <SheetFooter className="border-t sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Salvando…" : "Salvar (Ctrl+Enter)"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function DrawerDetalheEvento({
  evento,
  aoFechar,
  aoEditar,
  aoCancelarEvento,
}: {
  evento: EventoResumo | null;
  aoFechar: () => void;
  aoEditar: (e: EventoResumo) => void;
  aoCancelarEvento: (e: EventoResumo) => void;
}) {
  const { pode } = useSessao();
  const { data: participacoes = [], isLoading } = useQuery({
    queryKey: ["evento-participacoes", evento?.id],
    enabled: Boolean(evento?.id),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vw_participacoes")
        .select("*")
        .eq("evento_id", evento!.id)
        .order("pessoa_nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <Sheet open={Boolean(evento)} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-2xl">
        {evento && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <SheetTitle className={evento.cancelado ? "line-through opacity-75" : ""}>{evento.nome}</SheetTitle>
                <Badge variant="secondary">{ROTULO_TIPO_EVENTO[evento.tipo]}</Badge>
                <Badge variant="outline">{ROTULO_MODALIDADE[evento.modalidade]}</Badge>
                {evento.cancelado && <Badge variant="destructive">Cancelado</Badge>}
              </div>
              <SheetDescription className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" aria-hidden />
                  {formatarPeriodo(evento.data_inicio, evento.data_fim)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden />
                  {localTexto(evento)}
                </span>
              </SheetDescription>
            </SheetHeader>

            <div className="flex flex-wrap gap-2 px-4">
              {pode("escrever") && (
                <Button size="sm" variant="outline" onClick={() => aoEditar(evento)}>
                  <Pencil aria-hidden /> Editar
                </Button>
              )}
              <Button size="sm" variant="outline" asChild>
                <Link href={`/solicitacoes?evento=${evento.id}`}>Ver solicitações ({evento.qtd_solicitacoes})</Link>
              </Button>
              {pode("escrever") && !evento.cancelado && (
                <>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/solicitacoes?novo=1&evento=${evento.id}`}>
                      <Plus aria-hidden /> Registrar solicitação
                    </Link>
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => aoCancelarEvento(evento)}>
                    <Ban aria-hidden /> Cancelar evento inteiro
                  </Button>
                </>
              )}
            </div>

            <Tabs defaultValue="participantes" className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <TabsList className="w-full justify-start">
                <TabsTrigger value="participantes">Participantes ({evento.pessoas_ativas} ativos)</TabsTrigger>
                <TabsTrigger value="resumo">Detalhes</TabsTrigger>
                <TabsTrigger value="anexos">Anexos</TabsTrigger>
                <TabsTrigger value="historico">Histórico</TabsTrigger>
              </TabsList>
              <ScrollArea className="mt-3 flex-1 pr-2">
                <TabsContent value="participantes" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="tabular text-xs text-muted-foreground">
                      {evento.pessoas_ativas} ativos · {evento.pessoas_canceladas} cancelados · {evento.qtd_sei} SEI distintos
                    </p>
                    {participacoes.length > 0 && (
                      <BotaoExportar
                        nome={`lista-presenca-${evento.nome.slice(0, 30)}`}
                        colunas={COLUNAS_PRESENCA}
                        obterLinhas={() => participacoes}
                      />
                    )}
                  </div>
                  {isLoading ? (
                    <p className="text-sm text-muted-foreground">Carregando participantes…</p>
                  ) : participacoes.length === 0 ? (
                    <EstadoVazio titulo="Nenhum participante vinculado" />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Participante</TableHead>
                          <TableHead>SEI</TableHead>
                          <TableHead>Situação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {participacoes.map((p) => (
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
                  )}
                </TabsContent>

                <TabsContent value="resumo">
                  <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Organizador</dt>
                      <dd>{evento.organizador || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Custo / Vagas</dt>
                      <dd>
                        {evento.sem_custo ? "Sem custo" : "Com custo / padrão"}
                        {evento.vagas !== null ? ` · ${evento.vagas} vagas` : ""}
                      </dd>
                    </div>
                    {evento.link && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Link</dt>
                        <dd>
                          <a
                            href={evento.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {evento.link} <ExternalLink className="size-3" aria-hidden />
                          </a>
                        </dd>
                      </div>
                    )}
                    {evento.descricao && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Descrição</dt>
                        <dd className="whitespace-pre-wrap">{evento.descricao}</dd>
                      </div>
                    )}
                  </dl>
                </TabsContent>

                <TabsContent value="anexos">
                  <PainelAnexos entidade="evento" entidadeId={evento.id} />
                </TabsContent>
                <TabsContent value="historico">
                  <AbaHistorico tabela="eventos" registroId={evento.id} />
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ModalCancelarEvento({
  evento,
  motivos,
  aoFechar,
  aoConcluir,
}: {
  evento: EventoResumo | null;
  motivos: Motivo[];
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const [data, setData] = useState(hojeISO());
  const [motivoId, setMotivoId] = useState<string>(motivos[0] ? String(motivos[0].id) : "");
  const [detalhe, setDetalhe] = useState("");
  const [solicitadoPor, setSolicitadoPor] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [enviando, setEnviando] = useState(false);

  const motivoSelecionado = motivos.find((m) => String(m.id) === motivoId);
  const exigeDetalhe = motivoSelecionado?.nome.toLowerCase() === "outro";

  const confirmar = async () => {
    if (!evento) return;
    setEnviando(true);
    const r = await cancelarEventoInteiro({
      evento_id: evento.id,
      data,
      motivo_id: Number(motivoId),
      motivo_detalhe: detalhe || null,
      solicitado_por: solicitadoPor || null,
      observacoes: observacoes || null,
    });
    setEnviando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(`Evento cancelado. ${pluralizar(r.dados, "solicitação cancelada", "solicitações canceladas")}.`);
    aoConcluir();
  };

  return (
    <Dialog open={Boolean(evento)} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cancelar evento inteiro</DialogTitle>
          <DialogDescription>
            {evento
              ? `O evento "${evento.nome}" será marcado como cancelado e todas as solicitações ativas (${evento.pessoas_ativas} participantes ativos) receberão um cancelamento.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ce-data">Data do cancelamento *</Label>
              <Input id="ce-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ce-motivo">Motivo *</Label>
              <Select value={motivoId} onValueChange={setMotivoId}>
                <SelectTrigger id="ce-motivo">
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {motivos.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {exigeDetalhe && (
            <div className="space-y-1.5">
              <Label htmlFor="ce-det">Detalhe do motivo *</Label>
              <Input id="ce-det" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="ce-por">Solicitado por</Label>
            <Input id="ce-por" value={solicitadoPor} onChange={(e) => setSolicitadoPor(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ce-obs">Observações</Label>
            <Textarea id="ce-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Voltar
          </Button>
          <Button
            variant="destructive"
            disabled={enviando || !motivoId || (exigeDetalhe && detalhe.trim().length < 3)}
            onClick={confirmar}
          >
            {enviando ? "Cancelando…" : "Confirmar cancelamento em lote"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ModalFusaoEventos({
  aberto,
  similares,
  aoFechar,
  aoConcluir,
}: {
  aberto: boolean;
  similares: ParSimilar[];
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const [manter, setManter] = useState<EventoOpcao | null>(null);
  const [remover, setRemover] = useState<EventoOpcao | null>(null);
  const [fundindo, setFundindo] = useState(false);

  const paraOpcao = (id: string, nome: string): EventoOpcao => ({
    id,
    nome,
    data_inicio: null,
    data_fim: null,
    cidade: null,
    uf: null,
    pais: "Brasil",
    modalidade: "presencial",
    sem_custo: false,
  });

  const executar = async () => {
    if (!manter || !remover) return;
    setFundindo(true);
    const r = await fundirEventos(manter.id, remover.id);
    setFundindo(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success("Eventos fundidos. Todas as solicitações, itens de agenda e anexos foram preservados.");
    aoConcluir();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Fundir eventos duplicados</DialogTitle>
          <DialogDescription>
            Move todas as solicitações, itens da agenda e anexos do evento removido para o evento mantido.
          </DialogDescription>
        </DialogHeader>
        {similares.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Sugestões por similaridade ({similares.length})</p>
            <ScrollArea className="max-h-44 rounded-md border">
              <ul className="divide-y">
                {similares.map((s) => (
                  <li key={`${s.evento_a}-${s.evento_b}`} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{s.nome_a}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        com <span className="text-foreground">{s.nome_b}</span> ({Math.round(s.similaridade * 100)}%)
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setManter(paraOpcao(s.evento_a, s.nome_a));
                        setRemover(paraOpcao(s.evento_b, s.nome_b));
                      }}
                    >
                      Selecionar
                    </Button>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
          <div className="space-y-1.5">
            <Label>Manter (evento principal)</Label>
            <SeletorEvento valor={manter} aoMudar={setManter} permitirCriar={false} />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Inverter seleção"
            onClick={() => {
              const tmp = manter;
              setManter(remover);
              setRemover(tmp);
            }}
          >
            <ArrowLeftRight />
          </Button>
          <div className="space-y-1.5">
            <Label>Remover (será incorporado)</Label>
            <SeletorEvento valor={remover} aoMudar={setRemover} permitirCriar={false} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
          <Button disabled={fundindo || !manter || !remover || manter.id === remover.id} onClick={executar}>
            {fundindo ? "Fundindo…" : "Confirmar fusão"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EventosView({
  eventos,
  total,
  pagina,
  porPagina,
  similares,
  motivos,
  detalheInicial,
  abrirNovo,
  filtros,
}: {
  eventos: EventoResumo[];
  total: number;
  pagina: number;
  porPagina: number;
  similares: ParSimilar[];
  motivos: Motivo[];
  detalheInicial: EventoResumo | null;
  abrirNovo: boolean;
  filtros: { q: string; tipo: string; modalidade: string; situacao: string; ordem: string };
}) {
  const router = useRouter();
  const { pode } = useSessao();
  const { definir } = useParametrosUrl();
  const [busca, setBusca] = useState(filtros.q);
  const [formAberto, setFormAberto] = useState(abrirNovo && pode("escrever"));
  const [editando, setEditando] = useState<EventoResumo | null>(null);
  const [detalhe, setDetalhe] = useState<EventoResumo | null>(detalheInicial);
  const [cancelando, setCancelando] = useState<EventoResumo | null>(null);
  const [fusaoAberta, setFusaoAberta] = useState(false);

  const recarregar = () => router.refresh();

  const obterTodosParaExportar = async (): Promise<EventoResumo[]> => {
    const supabase = createClient();
    let q = supabase.from("vw_eventos_resumo").select("*").order("data_inicio", { ascending: false }).limit(5000);
    if (filtros.q) q = q.ilike("nome_busca", `%${termoBusca(filtros.q)}%`);
    if (filtros.tipo) q = q.eq("tipo", filtros.tipo as TipoEvento);
    if (filtros.modalidade) q = q.eq("modalidade", filtros.modalidade as ModalidadeEvento);
    if (filtros.situacao === "ativos") q = q.eq("cancelado", false);
    else if (filtros.situacao === "cancelados") q = q.eq("cancelado", true);
    else if (filtros.situacao === "sem_data") q = q.is("data_inicio", null);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  };

  return (
    <div className="space-y-4">
      <AtualizarAoMudar tabelas={["eventos", "solicitacoes", "cancelamentos"]} />
      <CabecalhoPagina
        titulo="Eventos"
        descricao="Catálogo de congressos, cursos, seminários e atividades educacionais com participantes."
        acoes={
          <>
            <BotaoExportar nome="eventos-diaca" colunas={COLUNAS_EXPORT} obterLinhas={obterTodosParaExportar} />
            {pode("fundir_cadastros") && (
              <Button variant="outline" size="sm" onClick={() => setFusaoAberta(true)}>
                <GitMerge aria-hidden />
                Fundir duplicados
                {similares.length > 0 && (
                  <Badge variant="secondary" className="ml-1 tabular">
                    {similares.length}
                  </Badge>
                )}
              </Button>
            )}
            {pode("escrever") && (
              <Button
                size="sm"
                onClick={() => {
                  setEditando(null);
                  setFormAberto(true);
                }}
              >
                <Plus aria-hidden /> Novo evento
              </Button>
            )}
          </>
        }
      />

      <div className="nao-imprimir flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <form
          className="relative flex min-w-56 flex-1 items-center"
          onSubmit={(e) => {
            e.preventDefault();
            definir({ q: busca });
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            placeholder="Buscar evento (sem acento)…"
            className="pl-8"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar evento"
          />
        </form>
        <Select value={filtros.tipo || "todos"} onValueChange={(v) => definir({ tipo: v })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Tipo de evento">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            {opcoes(ROTULO_TIPO_EVENTO).map((o) => (
              <SelectItem key={o.valor} value={o.valor}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtros.modalidade || "todos"} onValueChange={(v) => definir({ modalidade: v })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Modalidade">
            <SelectValue placeholder="Modalidade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas modalidades</SelectItem>
            {opcoes(ROTULO_MODALIDADE).map((o) => (
              <SelectItem key={o.valor} value={o.valor}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtros.situacao} onValueChange={(v) => definir({ situacao: v })}>
          <SelectTrigger size="sm" className="w-36" aria-label="Situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas situações</SelectItem>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="cancelados">Cancelados</SelectItem>
            <SelectItem value="sem_data">Sem data definida</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filtros.ordem} onValueChange={(v) => definir({ ordem: v })}>
          <SelectTrigger size="sm" className="w-44" aria-label="Ordenação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="data_desc">Mais recentes</SelectItem>
            <SelectItem value="data_asc">Mais antigos</SelectItem>
            <SelectItem value="pessoas">Mais participantes</SelectItem>
            <SelectItem value="nome">Ordem alfabética</SelectItem>
          </SelectContent>
        </Select>
        {(filtros.q || filtros.tipo || filtros.modalidade || filtros.situacao !== "todos") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setBusca("");
              definir({ q: null, tipo: null, modalidade: null, situacao: null });
            }}
          >
            Limpar
          </Button>
        )}
      </div>

      {eventos.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum evento encontrado"
          descricao="Cadastre um evento ou importe a planilha DIACA."
          acao={
            pode("escrever") ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditando(null);
                  setFormAberto(true);
                }}
              >
                <Plus aria-hidden /> Novo evento
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Evento</TableHead>
                <TableHead>Período</TableHead>
                <TableHead>Local</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Participantes</TableHead>
                <TableHead className="text-right">SEI</TableHead>
                <TableHead className="nao-imprimir w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {eventos.map((e) => (
                <TableRow key={e.id} className={e.cancelado ? "opacity-75" : ""}>
                  <TableCell className="max-w-md">
                    <button
                      type="button"
                      onClick={() => setDetalhe(e)}
                      className={`text-left font-medium hover:text-primary hover:underline ${e.cancelado ? "line-through" : ""}`}
                    >
                      {e.nome}
                    </button>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {e.cancelado && <Badge variant="destructive">Cancelado</Badge>}
                      {e.sem_custo && <Badge variant="outline">Sem custo</Badge>}
                      {e.qtd_pendentes > 0 && (
                        <Badge className="bg-status-pendente-bg text-status-pendente hover:bg-status-pendente-bg">
                          {e.qtd_pendentes} pendente{e.qtd_pendentes > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="tabular whitespace-nowrap">{formatarPeriodo(e.data_inicio, e.data_fim)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{localTexto(e)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="text-xs">{ROTULO_TIPO_EVENTO[e.tipo]}</span>
                    <p className="text-xs text-muted-foreground">{ROTULO_MODALIDADE[e.modalidade]}</p>
                  </TableCell>
                  <TableCell className="tabular text-right">
                    <span className="font-medium">{e.pessoas_ativas}</span>
                    {e.pessoas_canceladas > 0 && (
                      <span className="text-xs text-status-cancelada"> (−{e.pessoas_canceladas})</span>
                    )}
                  </TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">{e.qtd_sei}</TableCell>
                  <TableCell className="nao-imprimir">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Ações para ${e.nome}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setDetalhe(e)}>Ver detalhes e participantes</DropdownMenuItem>
                        {pode("escrever") && (
                          <DropdownMenuItem
                            onClick={() => {
                              setEditando(e);
                              setFormAberto(true);
                            }}
                          >
                            <Pencil aria-hidden /> Editar
                          </DropdownMenuItem>
                        )}
                        {pode("escrever") && !e.cancelado && (
                          <DropdownMenuItem onClick={() => setCancelando(e)} className="text-destructive focus:text-destructive">
                            <Ban aria-hidden /> Cancelar evento inteiro
                          </DropdownMenuItem>
                        )}
                        {pode("excluir_logico") && e.cancelado && (
                          <DropdownMenuItem
                            onClick={async () => {
                              const r = await reativarEvento(e.id);
                              if (!r.ok) toast.error(r.erro);
                              else {
                                toast.success("Evento reativado.");
                                recarregar();
                              }
                            }}
                          >
                            <RotateCcw aria-hidden /> Reativar evento
                          </DropdownMenuItem>
                        )}
                        {pode("exclusao_definitiva") && e.qtd_solicitacoes === 0 && (
                          <>
                            <DropdownMenuSeparator />
                            <Confirmar
                              titulo="Excluir evento definitivamente"
                              descricao={`O evento "${e.nome}" será apagado permanentemente.`}
                              textoConfirmar="Excluir"
                              aoConfirmar={async () => {
                                const r = await excluirEventoDefinitivo(e.id);
                                if (!r.ok) toast.error(r.erro);
                                else {
                                  toast.success("Evento excluído.");
                                  recarregar();
                                }
                              }}
                              gatilho={
                                <DropdownMenuItem
                                  onSelect={(e2) => e2.preventDefault()}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 aria-hidden /> Excluir definitivamente
                                </DropdownMenuItem>
                              }
                            />
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Paginacao
        total={total}
        pagina={pagina}
        porPagina={porPagina}
        resumo={pluralizar(total, "evento encontrado", "eventos encontrados")}
      />

      <DrawerFormularioEvento
        aberto={formAberto}
        evento={editando}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
          if (abrirNovo) definir({ novo: null }, { manterPagina: true });
        }}
        aoSalvar={recarregar}
      />

      <DrawerDetalheEvento
        evento={detalhe}
        aoFechar={() => {
          setDetalhe(null);
          if (detalheInicial) definir({ ver: null }, { manterPagina: true });
        }}
        aoEditar={(e) => {
          setDetalhe(null);
          setEditando(e);
          setFormAberto(true);
        }}
        aoCancelarEvento={(e) => {
          setDetalhe(null);
          setCancelando(e);
        }}
      />

      <ModalCancelarEvento
        evento={cancelando}
        motivos={motivos}
        aoFechar={() => setCancelando(null)}
        aoConcluir={() => {
          setCancelando(null);
          recarregar();
        }}
      />

      {fusaoAberta && (
        <ModalFusaoEventos
          aberto={fusaoAberta}
          similares={similares}
          aoFechar={() => setFusaoAberta(false)}
          aoConcluir={() => {
            setFusaoAberta(false);
            recarregar();
          }}
        />
      )}
    </div>
  );
}
