"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  Ban,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flag,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Confirmar } from "@/components/comum/confirmar";
import { SeletorPessoaUnica, type PessoaOpcao } from "@/components/comum/seletor-pessoa";
import { StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { useSessao } from "@/components/layout/sessao-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { PainelAnexos } from "@/features/anexos/painel-anexos";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRealtime } from "@/hooks/use-realtime";
import { dataLocal, formatarData, formatarPeriodo, hojeISO, MESES_LONGOS, paraISO } from "@/lib/datas";
import { baixarBlob } from "@/lib/exportar";
import { opcoes, ROTULO_MODALIDADE, ROTULO_TIPO_AGENDA, ROTULO_TIPO_EVENTO, ROTULO_TIPO_PESSOA } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { ItemCalendario, TipoAgenda, TipoEvento } from "@/lib/supabase/database.types";
import { chaveBusca, pluralizar } from "@/lib/texto";
import { excluirAgendaItem, moverItemCalendario, salvarAgendaItem } from "./actions";
import { gerarIcs } from "./ics";

type Visao = "mes" | "semana" | "dia" | "agenda";
type CamadaId = "evento" | "educacional" | "prazo" | "cancelamento" | "reuniao" | "feriado";

const CAMADAS: { id: CamadaId; rotulo: string; cor: string; icone: typeof Ticket }[] = [
  { id: "evento", rotulo: "Eventos externos", cor: "var(--camada-evento)", icone: Ticket },
  { id: "educacional", rotulo: "Atividades educacionais", cor: "var(--camada-educacional)", icone: GraduationCap },
  { id: "prazo", rotulo: "Prazos", cor: "var(--camada-prazo)", icone: Clock },
  { id: "cancelamento", rotulo: "Cancelamentos", cor: "var(--camada-cancelamento)", icone: Ban },
  { id: "reuniao", rotulo: "Reuniões e lembretes", cor: "var(--camada-reuniao)", icone: CalendarCheck },
  { id: "feriado", rotulo: "Feriados", cor: "var(--camada-feriado)", icone: Flag },
];

function camadaDoItem(item: ItemCalendario): CamadaId {
  if (item.origem === "evento") return "evento";
  if (item.origem === "cancelamento") return "cancelamento";
  if (item.categoria === "atividade_educacional") return "educacional";
  if (item.categoria === "prazo") return "prazo";
  if (item.categoria === "feriado") return "feriado";
  return "reuniao";
}

function estiloCamada(camada: CamadaId) {
  return CAMADAS.find((c) => c.id === camada) ?? CAMADAS[0];
}

function diasDaSemana(semanaComeca: 0 | 1): string[] {
  const base = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  return semanaComeca === 1 ? [...base.slice(1), base[0]] : base;
}

type SegmentoSemana = {
  item: ItemCalendario;
  colInicio: number; // 0..6
  span: number; // 1..7
  faixa: number; // 0, 1, 2...
  continuaAntes: boolean;
  continuaDepois: boolean;
};

/** Calcula barras contínuas multi-dia dentro de uma semana (7 dias), alocando faixas sem sobreposição. */
function calcularSegmentosSemana(diasSemanaIso: string[], itens: ItemCalendario[]): SegmentoSemana[] {
  const iniSem = diasSemanaIso[0];
  const fimSem = diasSemanaIso[6];
  const relevantes = itens
    .filter((i) => i.data_inicio <= fimSem && (i.data_fim || i.data_inicio) >= iniSem)
    .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio) || (b.data_fim || b.data_inicio).localeCompare(a.data_fim || a.data_inicio));

  const ocupacao: boolean[][] = [];
  const segmentos: SegmentoSemana[] = [];

  for (const item of relevantes) {
    const fimItem = item.data_fim || item.data_inicio;
    const iniVis = item.data_inicio < iniSem ? iniSem : item.data_inicio;
    const fimVis = fimItem > fimSem ? fimSem : fimItem;
    const colInicio = diasSemanaIso.indexOf(iniVis);
    const colFim = diasSemanaIso.indexOf(fimVis);
    if (colInicio < 0 || colFim < 0) continue;

    let faixa = 0;
    while (true) {
      ocupacao[faixa] ??= Array(7).fill(false);
      let livre = true;
      for (let c = colInicio; c <= colFim; c++) {
        if (ocupacao[faixa][c]) {
          livre = false;
          break;
        }
      }
      if (livre) {
        for (let c = colInicio; c <= colFim; c++) ocupacao[faixa][c] = true;
        break;
      }
      faixa++;
    }

    segmentos.push({
      item,
      colInicio,
      span: colFim - colInicio + 1,
      faixa,
      continuaAntes: item.data_inicio < iniSem,
      continuaDepois: fimItem > fimSem,
    });
  }
  return segmentos;
}

type EventoSemData = {
  id: string;
  nome: string;
  tipo: TipoEvento;
  cidade: string | null;
  uf: string | null;
  pessoas_ativas: number;
  cancelado: boolean;
};

function FormAgendaDrawer({
  aberto,
  dataInicioInicial,
  dataFimInicial,
  tipoInicial,
  itemEdicao,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  dataInicioInicial: string;
  dataFimInicial: string;
  tipoInicial: TipoAgenda;
  itemEdicao: {
    id: string;
    titulo: string;
    tipo: TipoAgenda;
    data_inicio: string;
    data_fim: string | null;
    dia_inteiro: boolean;
    hora_inicio: string | null;
    hora_fim: string | null;
    local: string | null;
    descricao: string | null;
  } | null;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [titulo, setTitulo] = useState(itemEdicao?.titulo ?? "");
  const [tipo, setTipo] = useState<TipoAgenda>(itemEdicao?.tipo ?? tipoInicial);
  const [dataInicio, setDataInicio] = useState(itemEdicao?.data_inicio ?? dataInicioInicial);
  const [dataFim, setDataFim] = useState(itemEdicao?.data_fim ?? dataFimInicial);
  const [diaInteiro, setDiaInteiro] = useState(itemEdicao?.dia_inteiro ?? true);
  const [horaInicio, setHoraInicio] = useState(itemEdicao?.hora_inicio?.slice(0, 5) ?? "09:00");
  const [horaFim, setHoraFim] = useState(itemEdicao?.hora_fim?.slice(0, 5) ?? "10:00");
  const [local, setLocal] = useState(itemEdicao?.local ?? "");
  const [descricao, setDescricao] = useState(itemEdicao?.descricao ?? "");
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    const r = await salvarAgendaItem({
      id: itemEdicao?.id,
      titulo,
      tipo,
      data_inicio: dataInicio,
      data_fim: dataFim || dataInicio,
      dia_inteiro: diaInteiro,
      hora_inicio: diaInteiro ? null : horaInicio,
      hora_fim: diaInteiro ? null : horaFim,
      local: local || null,
      descricao: descricao || null,
    });
    setSalvando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(itemEdicao ? "Item de agenda atualizado." : "Item de agenda salvo.");
    aoSalvar();
    aoFechar();
  };

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{itemEdicao ? "Editar item da agenda" : "Novo item na agenda"}</SheetTitle>
          <SheetDescription>Prazos, reuniões, lembretes, feriados e atividades educacionais.</SheetDescription>
        </SheetHeader>
        <form onSubmit={enviar} className="flex min-h-0 flex-1 flex-col">
          <ScrollArea className="flex-1 px-4">
            <div className="space-y-4 pb-4">
              <div className="space-y-1.5">
                <Label htmlFor="ag-titulo">Título *</Label>
                <Input id="ag-titulo" required value={titulo} onChange={(e) => setTitulo(e.target.value)} autoFocus />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ag-tipo">Categoria *</Label>
                <Select value={tipo} onValueChange={(v) => setTipo(v as TipoAgenda)}>
                  <SelectTrigger id="ag-tipo">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {opcoes(ROTULO_TIPO_AGENDA).map((o) => (
                      <SelectItem key={o.valor} value={o.valor}>
                        {o.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ag-ini">Data de início *</Label>
                  <Input id="ag-ini" type="date" required value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ag-fim">Data de término</Label>
                  <Input id="ag-fim" type="date" min={dataInicio} value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <Label htmlFor="ag-dia">Dia inteiro</Label>
                <Switch id="ag-dia" checked={diaInteiro} onCheckedChange={setDiaInteiro} />
              </div>
              {!diaInteiro && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ag-hi">Hora início</Label>
                    <Input id="ag-hi" type="time" value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ag-hf">Hora fim</Label>
                    <Input id="ag-hf" type="time" value={horaFim} onChange={(e) => setHoraFim(e.target.value)} />
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="ag-local">Local</Label>
                <Input id="ag-local" value={local} onChange={(e) => setLocal(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ag-desc">Descrição</Label>
                <Textarea id="ag-desc" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
              </div>
            </div>
          </ScrollArea>
          <SheetFooter className="border-t sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function DetalheItemCalendario({
  item,
  temConflito,
  aoFechar,
  aoEditarAgenda,
  aoMudar,
}: {
  item: ItemCalendario | null;
  temConflito: boolean;
  aoFechar: () => void;
  aoEditarAgenda: (dados: NonNullable<Parameters<typeof FormAgendaDrawer>[0]["itemEdicao"]>) => void;
  aoMudar: () => void;
}) {
  const { pode } = useSessao();

  const { data: detalheEvento } = useQuery({
    queryKey: ["cal-detalhe-evento", item?.origem_id],
    enabled: Boolean(item && item.origem === "evento"),
    queryFn: async () => {
      const supabase = createClient();
      const [evRes, partRes] = await Promise.all([
        supabase.from("eventos").select("*").eq("id", item!.origem_id).single(),
        supabase.from("vw_participacoes").select("*").eq("evento_id", item!.origem_id).order("pessoa_nome"),
      ]);
      return { evento: evRes.data, participantes: partRes.data ?? [] };
    },
  });

  const { data: detalheAgenda } = useQuery({
    queryKey: ["cal-detalhe-agenda", item?.origem_id],
    enabled: Boolean(item && item.origem === "agenda"),
    queryFn: async () => {
      const supabase = createClient();
      const { data } = await supabase.from("agenda_itens").select("*").eq("id", item!.origem_id).single();
      return data;
    },
  });

  const { data: detalheCanc } = useQuery({
    queryKey: ["cal-detalhe-canc", item?.origem_id],
    enabled: Boolean(item && item.origem === "cancelamento"),
    queryFn: async () => {
      const supabase = createClient();
      const { data } = await supabase.from("vw_cancelamentos_resumo").select("*").eq("id", item!.origem_id).single();
      return data;
    },
  });

  return (
    <Sheet open={Boolean(item)} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-2xl">
        {item && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <SheetTitle className={item.situacao === "cancelado" ? "line-through opacity-75" : ""}>{item.titulo}</SheetTitle>
                {item.situacao === "cancelado" && <Badge variant="destructive">Cancelado</Badge>}
                {temConflito && (
                  <Badge className="bg-status-pendente-bg text-status-pendente">
                    <AlertTriangle className="mr-1 size-3" aria-hidden /> Conflito de agenda
                  </Badge>
                )}
              </div>
              <SheetDescription className="flex flex-wrap items-center gap-3">
                <span>{formatarPeriodo(item.data_inicio, item.data_fim)}</span>
                {item.local && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" aria-hidden /> {item.local}
                  </span>
                )}
              </SheetDescription>
            </SheetHeader>

            <ScrollArea className="flex-1 px-4 pb-4">
              {item.origem === "evento" && detalheEvento?.evento && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/eventos?ver=${item.origem_id}`}>
                        <Pencil aria-hidden /> Editar / Ver cadastro
                      </Link>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/solicitacoes?evento=${item.origem_id}`}>Ver solicitações</Link>
                    </Button>
                    {pode("escrever") && (
                      <>
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/solicitacoes?novo=1&evento=${item.origem_id}`}>
                            <Plus aria-hidden /> Registrar solicitação
                          </Link>
                        </Button>
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/cancelamentos?novo=1&evento=${item.origem_id}`}>
                            <Ban aria-hidden /> Registrar cancelamento
                          </Link>
                        </Button>
                      </>
                    )}
                  </div>

                  <dl className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Tipo / Modalidade</dt>
                      <dd>
                        {ROTULO_TIPO_EVENTO[detalheEvento.evento.tipo]} · {ROTULO_MODALIDADE[detalheEvento.evento.modalidade]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Local</dt>
                      <dd>
                        {[detalheEvento.evento.cidade, detalheEvento.evento.uf].filter(Boolean).join("/") || "—"} (
                        {detalheEvento.evento.pais})
                      </dd>
                    </div>
                    {detalheEvento.evento.link && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Link</dt>
                        <dd>
                          <a
                            href={detalheEvento.evento.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline"
                          >
                            {detalheEvento.evento.link}
                          </a>
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      Participantes ({detalheEvento.participantes.filter((p) => p.situacao === "ativo").length} ativos)
                    </p>
                    {detalheEvento.participantes.length === 0 ? (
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
                          {detalheEvento.participantes.map((p) => (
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
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium">Anexos do evento</p>
                    <PainelAnexos entidade="evento" entidadeId={item.origem_id} />
                  </div>
                </div>
              )}

              {item.origem === "agenda" && detalheAgenda && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {pode("escrever") && (
                      <Button size="sm" variant="outline" onClick={() => aoEditarAgenda(detalheAgenda)}>
                        <Pencil aria-hidden /> Editar
                      </Button>
                    )}
                    {pode("exclusao_definitiva") && (
                      <Confirmar
                        titulo="Excluir item da agenda"
                        descricao={`Excluir "${detalheAgenda.titulo}"?`}
                        textoConfirmar="Excluir"
                        aoConfirmar={async () => {
                          const r = await excluirAgendaItem(detalheAgenda.id);
                          if (!r.ok) toast.error(r.erro);
                          else {
                            toast.success("Item excluído.");
                            aoFechar();
                            aoMudar();
                          }
                        }}
                        gatilho={
                          <Button size="sm" variant="destructive">
                            <Trash2 aria-hidden /> Excluir
                          </Button>
                        }
                      />
                    )}
                  </div>
                  <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Categoria</dt>
                      <dd>{ROTULO_TIPO_AGENDA[detalheAgenda.tipo]}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Horário</dt>
                      <dd>
                        {detalheAgenda.dia_inteiro
                          ? "Dia inteiro"
                          : `${detalheAgenda.hora_inicio?.slice(0, 5) ?? ""} – ${detalheAgenda.hora_fim?.slice(0, 5) ?? ""}`}
                      </dd>
                    </div>
                    {detalheAgenda.descricao && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Descrição</dt>
                        <dd className="whitespace-pre-wrap">{detalheAgenda.descricao}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}

              {item.origem === "cancelamento" && detalheCanc && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/processos?sei=${detalheCanc.processo_sei}`}>Ver processo SEI</Link>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/cancelamentos?sei=${detalheCanc.processo_sei}`}>Abrir em Cancelamentos</Link>
                    </Button>
                  </div>
                  <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">SEI</dt>
                      <dd className="tabular font-mono">{detalheCanc.processo_sei}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Pessoas canceladas</dt>
                      <dd className="tabular font-medium">{detalheCanc.quantidade_pessoas}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Nomes</dt>
                      <dd>{detalheCanc.nomes_cancelados || "—"}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Motivo</dt>
                      <dd>{detalheCanc.motivo_nome || "—"}</dd>
                    </div>
                  </dl>
                </div>
              )}
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function CalendarioView({
  exercicio,
  semanaComeca,
  eventosSemData,
  abrirNovoAgenda,
  dataUrl,
}: {
  exercicio: number;
  semanaComeca: 0 | 1;
  eventosSemData: EventoSemData[];
  abrirNovoAgenda: boolean;
  dataUrl: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const { pode } = useSessao();
  const ehCelular = useIsMobile();

  const [visaoManual, setVisaoManual] = useState<Visao | null>(null);
  const visao: Visao = visaoManual ?? (ehCelular ? "agenda" : "mes");

  const [dataRef, setDataRef] = useState<string>(() => {
    if (dataUrl && /^\d{4}-\d{2}-\d{2}$/.test(dataUrl)) return dataUrl;
    const h = hojeISO();
    return Number(h.slice(0, 4)) === exercicio ? h : `${exercicio}-01-01`;
  });

  const [camadasAtivas, setCamadasAtivas] = useState<Set<CamadaId>>(
    () => new Set<CamadaId>(["evento", "educacional", "prazo", "cancelamento", "reuniao", "feriado"]),
  );
  const [filtroTexto, setFiltroTexto] = useState("");
  const [filtroLocal, setFiltroLocal] = useState("");
  const [filtroTipoEv, setFiltroTipoEv] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [filtroPessoa, setFiltroPessoa] = useState<PessoaOpcao | null>(null);
  const [filtroSei, setFiltroSei] = useState("");

  // Interações
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);
  const [itemDetalhe, setItemDetalhe] = useState<ItemCalendario | null>(null);
  const [formAgenda, setFormAgenda] = useState<{
    aberto: boolean;
    inicio: string;
    fim: string;
    tipo: TipoAgenda;
    edicao: NonNullable<Parameters<typeof FormAgendaDrawer>[0]["itemEdicao"]> | null;
  }>({
    aberto: abrirNovoAgenda && pode("escrever"),
    inicio: hojeISO(),
    fim: hojeISO(),
    tipo: "lembrete",
    edicao: null,
  });

  // Arrastar para criar intervalo (multi-dia) e arrastar item para mover data
  const [arrasteInicio, setArrasteInicio] = useState<string | null>(null);
  const [arrasteFim, setArrasteFim] = useState<string | null>(null);
  const [movendoConfirmar, setMovendoConfirmar] = useState<{ item: ItemCalendario; destino: string } | null>(null);

  // Calcula intervalo visível
  const { inicioGrade, fimGrade, semanas } = useMemo(() => {
    const base = dataLocal(dataRef);
    let ini: Date;
    let fim: Date;
    if (visao === "mes") {
      ini = startOfWeek(startOfMonth(base), { weekStartsOn: semanaComeca });
      fim = endOfWeek(endOfMonth(base), { weekStartsOn: semanaComeca });
    } else if (visao === "semana") {
      ini = startOfWeek(base, { weekStartsOn: semanaComeca });
      fim = endOfWeek(base, { weekStartsOn: semanaComeca });
    } else if (visao === "dia") {
      ini = base;
      fim = base;
    } else {
      ini = startOfMonth(base);
      fim = endOfMonth(base);
    }

    const sems: string[][] = [];
    let cursor = ini;
    while (cursor <= fim) {
      const sem: string[] = [];
      for (let i = 0; i < 7; i++) {
        sem.push(paraISO(addDays(cursor, i)));
      }
      sems.push(sem);
      cursor = addDays(cursor, 7);
    }
    return { inicioGrade: paraISO(ini), fimGrade: paraISO(fim), semanas: sems };
  }, [dataRef, visao, semanaComeca]);

  const chaveQuery = ["calendario", inicioGrade, fimGrade];
  const { data: dadosCal, isFetching } = useQuery({
    queryKey: chaveQuery,
    queryFn: async () => {
      const supabase = createClient();
      const [itensRes, conflitosRes] = await Promise.all([
        supabase
          .from("vw_calendario")
          .select("*")
          .lte("data_inicio", fimGrade)
          .gte("data_fim", inicioGrade)
          .order("data_inicio"),
        supabase.from("vw_conflitos_agenda").select("evento_a_id, evento_b_id"),
      ]);
      const conflitosIds = new Set<string>();
      for (const c of conflitosRes.data ?? []) {
        conflitosIds.add(c.evento_a_id);
        conflitosIds.add(c.evento_b_id);
      }
      return { itens: itensRes.data ?? [], conflitosIds };
    },
  });

  // Se filtrar por pessoa ou SEI, busca os IDs de eventos vinculados
  const { data: eventosFiltradosPorVinculo } = useQuery({
    queryKey: ["cal-filtro-vinculo", filtroPessoa?.id, filtroSei],
    enabled: Boolean(filtroPessoa?.id || filtroSei.trim().length >= 3),
    queryFn: async () => {
      const supabase = createClient();
      const ids = new Set<string>();
      if (filtroPessoa?.id) {
        const { data } = await supabase.from("vw_participacoes").select("evento_id").eq("pessoa_id", filtroPessoa.id);
        for (const r of data ?? []) if (r.evento_id) ids.add(r.evento_id);
      }
      if (filtroSei.trim().length >= 3) {
        const { data } = await supabase
          .from("solicitacoes")
          .select("evento_id")
          .is("deleted_at", null)
          .ilike("processo_sei", `%${filtroSei.trim()}%`);
        const seiSet = new Set<string>();
        for (const r of data ?? []) if (r.evento_id) seiSet.add(r.evento_id);
        if (filtroPessoa?.id) {
          return new Set(Array.from(ids).filter((x) => seiSet.has(x)));
        }
        return seiSet;
      }
      return ids;
    },
  });

  const recarregar = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["calendario"] });
    router.refresh();
  }, [qc, router]);

  useRealtime(["eventos", "agenda_itens", "cancelamentos", "solicitacoes"], () => {
    void qc.invalidateQueries({ queryKey: ["calendario"] });
  });

  const navegar = useCallback(
    (dir: -1 | 1) => {
      const d = dataLocal(dataRef);
      const prox =
        visao === "mes" || visao === "agenda"
          ? dir > 0
            ? addMonths(d, 1)
            : subMonths(d, 1)
          : visao === "semana"
            ? dir > 0
              ? addWeeks(d, 1)
              : subWeeks(d, 1)
            : dir > 0
              ? addDays(d, 1)
              : subDays(d, 1);
      setDataRef(paraISO(prox));
    },
    [dataRef, visao],
  );

  // Atalhos de teclado do calendário: m, s, d, a, t e setas
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        !el ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) ||
        el.isContentEditable ||
        el.closest("[role=dialog]")
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "m") setVisaoManual("mes");
      else if (k === "s") setVisaoManual("semana");
      else if (k === "d") setVisaoManual("dia");
      else if (k === "a") setVisaoManual("agenda");
      else if (k === "t") setDataRef(hojeISO());
      else if (e.key === "ArrowLeft") navegar(-1);
      else if (e.key === "ArrowRight") navegar(1);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [navegar]);

  const todosItens = useMemo(() => dadosCal?.itens ?? [], [dadosCal]);
  const conflitosIds = useMemo(() => dadosCal?.conflitosIds ?? new Set<string>(), [dadosCal]);

  // Contadores por camada (antes de ocultar camadas)
  const contadoresCamada = useMemo(() => {
    const m: Record<CamadaId, number> = { evento: 0, educacional: 0, prazo: 0, cancelamento: 0, reuniao: 0, feriado: 0 };
    for (const i of todosItens) m[camadaDoItem(i)]++;
    return m;
  }, [todosItens]);

  const itensFiltrados = useMemo(() => {
    const txt = chaveBusca(filtroTexto);
    const loc = chaveBusca(filtroLocal);
    return todosItens.filter((item) => {
      if (!camadasAtivas.has(camadaDoItem(item))) return false;
      if (txt && !chaveBusca(item.titulo).includes(txt)) return false;
      if (loc && !chaveBusca(item.local ?? "").includes(loc)) return false;
      if (filtroTipoEv !== "todos" && item.origem === "evento" && item.categoria !== filtroTipoEv) return false;
      if (filtroStatus === "ativos" && item.situacao === "cancelado") return false;
      if (filtroStatus === "cancelados" && item.situacao !== "cancelado") return false;
      if (eventosFiltradosPorVinculo) {
        if (item.origem === "evento") {
          if (!eventosFiltradosPorVinculo.has(item.origem_id)) return false;
        } else if (item.origem === "cancelamento" && filtroSei.trim().length >= 3) {
          if (!item.titulo.includes(filtroSei.trim())) return false;
        } else if (filtroPessoa || filtroSei.trim().length >= 3) {
          return false;
        }
      }
      return true;
    });
  }, [todosItens, camadasAtivas, filtroTexto, filtroLocal, filtroTipoEv, filtroStatus, eventosFiltradosPorVinculo, filtroPessoa, filtroSei]);

  const hoje = hojeISO();
  const baseData = dataLocal(dataRef);
  const mesAtual = baseData.getMonth();
  const anoAtual = baseData.getFullYear();

  const tituloPeriodo =
    visao === "dia"
      ? format(baseData, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
      : visao === "semana"
        ? `Semana de ${formatarData(inicioGrade)} a ${formatarData(fimGrade)}`
        : `${MESES_LONGOS[mesAtual].charAt(0).toUpperCase()}${MESES_LONGOS[mesAtual].slice(1)} de ${anoAtual}`;

  const exportarIcs = () => {
    const ics = gerarIcs(itensFiltrados);
    baixarBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), `calendario-diaca-${inicioGrade}.ics`);
    toast.success(`Exportados ${itensFiltrados.length} itens em .ics.`);
  };

  const finalizarArrasteNovo = () => {
    if (!arrasteInicio || !arrasteFim) return;
    const [a, b] = arrasteInicio <= arrasteFim ? [arrasteInicio, arrasteFim] : [arrasteFim, arrasteInicio];
    setArrasteInicio(null);
    setArrasteFim(null);
    if (a !== b && pode("escrever")) {
      setFormAgenda({ aberto: true, inicio: a, fim: b, tipo: "reuniao", edicao: null });
    }
  };

  const confirmarMover = async () => {
    if (!movendoConfirmar) return;
    const { item, destino } = movendoConfirmar;
    if (item.origem === "cancelamento") return;
    const r = await moverItemCalendario({ origem: item.origem, id: item.origem_id, novaDataInicio: destino });
    setMovendoConfirmar(null);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(`"${item.titulo}" movido para ${formatarData(r.dados.novaInicio)}.`);
    recarregar();
  };

  const itensDoDia = useMemo(
    () =>
      diaSelecionado
        ? itensFiltrados.filter((i) => i.data_inicio <= diaSelecionado && (i.data_fim || i.data_inicio) >= diaSelecionado)
        : [],
    [diaSelecionado, itensFiltrados],
  );

  return (
    <div className="imprimir-paisagem space-y-4" onMouseUp={finalizarArrasteNovo}>
      <CabecalhoPagina
        titulo="Calendário"
        descricao="Eventos externos, atividades educacionais, prazos, cancelamentos e agenda institucional."
        acoes={
          <>
            <Button variant="outline" size="sm" onClick={exportarIcs}>
              <Download aria-hidden /> Exportar .ics
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer aria-hidden /> Imprimir A4
            </Button>
            {pode("escrever") && (
              <Button
                size="sm"
                onClick={() =>
                  setFormAgenda({ aberto: true, inicio: dataRef, fim: dataRef, tipo: "lembrete", edicao: null })
                }
              >
                <Plus aria-hidden /> Novo item
              </Button>
            )}
          </>
        }
      />

      {/* Faixa "Sem data definida" */}
      {eventosSemData.length > 0 && (
        <div className="nao-imprimir rounded-lg border border-status-pendente/40 bg-status-pendente-bg/30 p-3">
          <p className="text-xs font-semibold text-status-pendente">
            Eventos sem data definida ({eventosSemData.length}) — clique para definir o período:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {eventosSemData.slice(0, 10).map((e) => (
              <Link
                key={e.id}
                href={`/eventos?ver=${e.id}`}
                className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs hover:border-primary"
              >
                <span className="max-w-60 truncate font-medium">{e.nome}</span>
                {e.pessoas_ativas > 0 && <Badge variant="secondary">{e.pessoas_ativas}p</Badge>}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Barra de navegação e visualizações */}
      <div className="nao-imprimir flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setDataRef(hojeISO())}>
            Hoje
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => navegar(-1)} aria-label="Período anterior">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => navegar(1)} aria-label="Próximo período">
            <ChevronRight />
          </Button>
          <h2 className="ml-2 text-base font-semibold capitalize">{tituloPeriodo}</h2>
          {isFetching && <span className="text-xs text-muted-foreground">Atualizando…</span>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={String(mesAtual + 1)}
            onValueChange={(m) => setDataRef(`${anoAtual}-${String(m).padStart(2, "0")}-01`)}
          >
            <SelectTrigger size="sm" className="w-32" aria-label="Escolher mês">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MESES_LONGOS.map((nome, idx) => (
                <SelectItem key={nome} value={String(idx + 1)} className="capitalize">
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={String(anoAtual)}
            onValueChange={(a) => setDataRef(`${a}-${String(mesAtual + 1).padStart(2, "0")}-01`)}
          >
            <SelectTrigger size="sm" className="w-24" aria-label="Escolher ano">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[exercicio - 1, exercicio, exercicio + 1].map((a) => (
                <SelectItem key={a} value={String(a)}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex rounded-md border p-0.5" role="group" aria-label="Modo de visualização">
            {(
              [
                ["mes", "Mês"],
                ["semana", "Semana"],
                ["dia", "Dia"],
                ["agenda", "Agenda"],
              ] as [Visao, string][]
            ).map(([id, rotulo]) => (
              <Button
                key={id}
                size="xs"
                variant={visao === id ? "default" : "ghost"}
                onClick={() => setVisaoManual(id)}
              >
                {rotulo}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Camadas com ícone, cor e contador */}
      <div className="nao-imprimir flex flex-wrap gap-1.5" role="group" aria-label="Camadas do calendário">
        {CAMADAS.map((c) => {
          const ativa = camadasAtivas.has(c.id);
          const Icone = c.icone;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={ativa}
              onClick={() =>
                setCamadasAtivas((prev) => {
                  const prox = new Set(prev);
                  if (prox.has(c.id)) prox.delete(c.id);
                  else prox.add(c.id);
                  return prox;
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity ${
                ativa ? "bg-card shadow-2xs" : "opacity-45"
              }`}
              style={{ borderColor: ativa ? c.cor : undefined }}
            >
              <Icone className="size-3.5" style={{ color: c.cor }} aria-hidden />
              <span>{c.rotulo}</span>
              <span className="tabular rounded-full bg-muted px-1.5 text-[11px]">{contadoresCamada[c.id]}</span>
            </button>
          );
        })}
      </div>

      {/* Filtros adicionais */}
      <div className="nao-imprimir grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-6">
        <Input
          placeholder="Evento / título…"
          value={filtroTexto}
          onChange={(e) => setFiltroTexto(e.target.value)}
          aria-label="Filtrar por evento"
        />
        <SeletorPessoaUnica valor={filtroPessoa} aoMudar={setFiltroPessoa} placeholder="Filtrar pessoa…" permitirCriar={false} />
        <Input
          placeholder="Nº do SEI…"
          value={filtroSei}
          onChange={(e) => setFiltroSei(e.target.value)}
          aria-label="Filtrar por SEI"
        />
        <Input
          placeholder="Cidade / UF…"
          value={filtroLocal}
          onChange={(e) => setFiltroLocal(e.target.value)}
          aria-label="Filtrar por cidade ou UF"
        />
        <Select value={filtroTipoEv} onValueChange={setFiltroTipoEv}>
          <SelectTrigger size="sm" aria-label="Tipo de evento">
            <SelectValue placeholder="Tipo de evento" />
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
        <Select value={filtroStatus} onValueChange={setFiltroStatus}>
          <SelectTrigger size="sm" aria-label="Situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos status</SelectItem>
            <SelectItem value="ativos">Somente ativos</SelectItem>
            <SelectItem value="cancelados">Somente cancelados</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* VISUALIZAÇÃO MÊS / SEMANA */}
      {(visao === "mes" || visao === "semana") && (
        <div className="overflow-hidden rounded-lg border bg-card" role="grid" aria-label={`Calendário ${tituloPeriodo}`}>
          <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-xs font-medium text-muted-foreground" role="row">
            {diasDaSemana(semanaComeca).map((d) => (
              <div key={d} className="py-2" role="columnheader">
                {d}
              </div>
            ))}
          </div>

          <div className="divide-y">
            {semanas.map((diasSem) => {
              const segmentos = calcularSegmentosSemana(diasSem, itensFiltrados);
              const MAX_FAIXAS = visao === "semana" ? 8 : 3;
              const visiveis = segmentos.filter((s) => s.faixa < MAX_FAIXAS);

              return (
                <div key={diasSem[0]} className="relative" role="row">
                  {/* Células dos 7 dias */}
                  <div className="grid grid-cols-7 divide-x">
                    {diasSem.map((diaIso, colIdx) => {
                      const d = dataLocal(diaIso);
                      const foraMes = visao === "mes" && d.getMonth() !== mesAtual;
                      const ehHoje = diaIso === hoje;
                      const selecionando =
                        arrasteInicio &&
                        arrasteFim &&
                        diaIso >= (arrasteInicio <= arrasteFim ? arrasteInicio : arrasteFim) &&
                        diaIso <= (arrasteInicio <= arrasteFim ? arrasteFim : arrasteInicio);

                      const excedentes = segmentos.filter(
                        (s) => s.faixa >= MAX_FAIXAS && colIdx >= s.colInicio && colIdx < s.colInicio + s.span,
                      ).length;

                      const itensCelula = itensFiltrados.filter(
                        (i) => i.data_inicio <= diaIso && (i.data_fim || i.data_inicio) >= diaIso,
                      );

                      return (
                        <div
                          key={diaIso}
                          role="gridcell"
                          tabIndex={0}
                          aria-label={`${formatarData(diaIso)}, ${pluralizar(itensCelula.length, "item", "itens")}`}
                          onMouseDown={() => {
                            if (pode("escrever")) {
                              setArrasteInicio(diaIso);
                              setArrasteFim(diaIso);
                            }
                          }}
                          onMouseEnter={() => {
                            if (arrasteInicio) setArrasteFim(diaIso);
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const raw = e.dataTransfer.getData("application/x-diaca-cal");
                            if (!raw) return;
                            try {
                              const dragged = JSON.parse(raw) as ItemCalendario;
                              if (dragged.origem !== "cancelamento" && dragged.data_inicio !== diaIso) {
                                setMovendoConfirmar({ item: dragged, destino: diaIso });
                              }
                            } catch {
                              // ignora
                            }
                          }}
                          onClick={() => setDiaSelecionado(diaIso)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setDiaSelecionado(diaIso);
                            }
                          }}
                          className={`min-h-28 cursor-pointer p-1.5 transition-colors hover:bg-muted/30 ${
                            foraMes ? "bg-muted/20 text-muted-foreground" : ""
                          } ${selecionando ? "bg-accent/60" : ""}`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`tabular inline-flex size-6 items-center justify-center rounded-full text-xs font-medium ${
                                ehHoje ? "bg-primary text-primary-foreground" : ""
                              }`}
                            >
                              {d.getDate()}
                            </span>
                            {excedentes > 0 && (
                              <span className="text-[10px] font-medium text-primary">+{excedentes} mais</span>
                            )}
                          </div>

                          {/* No celular: pontos coloridos */}
                          <div className="mt-1 flex flex-wrap gap-1 sm:hidden">
                            {itensCelula.slice(0, 6).map((i) => (
                              <span
                                key={`${i.origem}-${i.origem_id}`}
                                className="size-2 rounded-full"
                                style={{ backgroundColor: estiloCamada(camadaDoItem(i)).cor }}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Barras contínuas multi-dia (desktop/tablet) */}
                  <div className="pointer-events-none absolute inset-x-0 top-8 hidden space-y-1 px-1 sm:block">
                    {Array.from({ length: Math.min(MAX_FAIXAS, Math.max(0, ...visiveis.map((v) => v.faixa + 1))) }).map(
                      (_, faixa) => (
                        <div key={faixa} className="grid grid-cols-7 gap-1">
                          {visiveis
                            .filter((s) => s.faixa === faixa)
                            .map((seg) => {
                              const cam = estiloCamada(camadaDoItem(seg.item));
                              const Icone = cam.icone;
                              const cancelado = seg.item.situacao === "cancelado";
                              const conflito = seg.item.origem === "evento" && conflitosIds.has(seg.item.origem_id);
                              const arrastavel = pode("escrever") && seg.item.origem !== "cancelamento";
                              return (
                                <button
                                  key={`${seg.item.origem}-${seg.item.origem_id}-${seg.colInicio}`}
                                  type="button"
                                  draggable={arrastavel}
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData("application/x-diaca-cal", JSON.stringify(seg.item));
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setItemDetalhe(seg.item);
                                  }}
                                  style={{
                                    gridColumn: `${seg.colInicio + 1} / span ${seg.span}`,
                                    borderLeftColor: cam.cor,
                                    borderColor: cancelado ? cam.cor : undefined,
                                  }}
                                  title={`${seg.item.titulo} (${formatarPeriodo(seg.item.data_inicio, seg.item.data_fim)})${
                                    seg.item.local ? ` · ${seg.item.local}` : ""
                                  }`}
                                  className={`pointer-events-auto flex h-6 items-center gap-1 truncate rounded-sm border border-l-[3px] bg-background/95 px-1.5 text-left text-[11px] shadow-2xs hover:bg-accent ${
                                    cancelado ? "border-dashed line-through opacity-70" : ""
                                  }`}
                                >
                                  <Icone className="size-3 shrink-0" style={{ color: cam.cor }} aria-hidden />
                                  {conflito && (
                                    <span className="text-status-pendente" title="Conflito de agenda">
                                      ⚠
                                    </span>
                                  )}
                                  <span className="truncate font-medium">{seg.item.titulo}</span>
                                  {seg.item.qtd_pessoas ? (
                                    <span className="tabular ml-auto shrink-0 rounded bg-muted px-1 text-[10px] font-medium">
                                      {seg.item.qtd_pessoas} {seg.item.qtd_pessoas === 1 ? "pessoa" : "pessoas"}
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                        </div>
                      ),
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VISUALIZAÇÃO DIA */}
      {visao === "dia" && (
        <div className="space-y-2 rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium capitalize">{tituloPeriodo}</h3>
            {pode("escrever") && (
              <Button
                size="xs"
                variant="outline"
                onClick={() => setFormAgenda({ aberto: true, inicio: dataRef, fim: dataRef, tipo: "reuniao", edicao: null })}
              >
                <Plus aria-hidden /> Adicionar neste dia
              </Button>
            )}
          </div>
          {itensFiltrados.length === 0 ? (
            <EstadoVazio titulo="Nenhum item para este dia" />
          ) : (
            <ul className="divide-y">
              {itensFiltrados.map((item) => {
                const cam = estiloCamada(camadaDoItem(item));
                const Icone = cam.icone;
                return (
                  <li key={`${item.origem}-${item.origem_id}`}>
                    <button
                      type="button"
                      onClick={() => setItemDetalhe(item)}
                      className="flex w-full items-start gap-3 py-3 text-left hover:bg-muted/40"
                    >
                      <Icone className="mt-0.5 size-4 shrink-0" style={{ color: cam.cor }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className={`font-medium ${item.situacao === "cancelado" ? "line-through opacity-75" : ""}`}>
                          {item.origem === "evento" && conflitosIds.has(item.origem_id) && "⚠ "}
                          {item.titulo}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.dia_inteiro ? "Dia inteiro" : `${item.hora_inicio?.slice(0, 5)} – ${item.hora_fim?.slice(0, 5)}`}
                          {item.local ? ` · ${item.local}` : ""}
                        </p>
                      </div>
                      {item.qtd_pessoas ? (
                        <Badge variant="secondary" className="tabular">
                          <Users className="mr-1 size-3" aria-hidden /> {pluralizar(item.qtd_pessoas, "pessoa", "pessoas")}
                        </Badge>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* VISUALIZAÇÃO AGENDA (lista cronológica) */}
      {visao === "agenda" && (
        <div className="rounded-lg border bg-card">
          {itensFiltrados.length === 0 ? (
            <EstadoVazio titulo="Nenhum item no período selecionado" />
          ) : (
            <ul className="divide-y">
              {itensFiltrados.map((item) => {
                const cam = estiloCamada(camadaDoItem(item));
                const Icone = cam.icone;
                return (
                  <li key={`${item.origem}-${item.origem_id}`}>
                    <button
                      type="button"
                      onClick={() => setItemDetalhe(item)}
                      className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left text-sm hover:bg-muted/40"
                    >
                      <span className="tabular w-36 shrink-0 text-xs font-medium text-muted-foreground">
                        {formatarPeriodo(item.data_inicio, item.data_fim)}
                      </span>
                      <Icone className="size-4 shrink-0" style={{ color: cam.cor }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className={`font-medium ${item.situacao === "cancelado" ? "line-through opacity-75" : ""}`}>
                          {item.origem === "evento" && conflitosIds.has(item.origem_id) && "⚠ "}
                          {item.titulo}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {cam.rotulo}
                          {item.local ? ` · ${item.local}` : ""}
                        </p>
                      </div>
                      {item.qtd_pessoas ? (
                        <Badge variant="secondary" className="tabular">
                          {pluralizar(item.qtd_pessoas, "pessoa", "pessoas")}
                        </Badge>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Painel lateral do dia selecionado */}
      <Sheet open={Boolean(diaSelecionado)} onOpenChange={(v) => !v && setDiaSelecionado(null)}>
        <SheetContent className="w-full sm:max-w-md">
          {diaSelecionado && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <CalendarDays className="size-4" aria-hidden />
                  {formatarData(diaSelecionado)}
                </SheetTitle>
                <SheetDescription>{pluralizar(itensDoDia.length, "item neste dia", "itens neste dia")}</SheetDescription>
              </SheetHeader>
              {pode("escrever") && (
                <div className="flex flex-wrap gap-1.5 px-4">
                  <Button size="xs" variant="outline" asChild>
                    <Link href={`/eventos?novo=1`}>+ Evento</Link>
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const d = diaSelecionado;
                      setDiaSelecionado(null);
                      setFormAgenda({ aberto: true, inicio: d, fim: d, tipo: "prazo", edicao: null });
                    }}
                  >
                    + Prazo
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const d = diaSelecionado;
                      setDiaSelecionado(null);
                      setFormAgenda({ aberto: true, inicio: d, fim: d, tipo: "reuniao", edicao: null });
                    }}
                  >
                    + Reunião
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const d = diaSelecionado;
                      setDiaSelecionado(null);
                      setFormAgenda({ aberto: true, inicio: d, fim: d, tipo: "lembrete", edicao: null });
                    }}
                  >
                    + Lembrete
                  </Button>
                  <Button size="xs" variant="outline" asChild>
                    <Link href={`/solicitacoes?novo=1&data=${diaSelecionado}`}>+ Solicitação</Link>
                  </Button>
                </div>
              )}
              <ScrollArea className="flex-1 px-4 pb-4">
                {itensDoDia.length === 0 ? (
                  <EstadoVazio titulo="Dia livre" />
                ) : (
                  <ul className="divide-y">
                    {itensDoDia.map((i) => {
                      const cam = estiloCamada(camadaDoItem(i));
                      const Icone = cam.icone;
                      return (
                        <li key={`${i.origem}-${i.origem_id}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setDiaSelecionado(null);
                              setItemDetalhe(i);
                            }}
                            className="flex w-full items-start gap-2.5 py-2.5 text-left text-sm hover:bg-muted/40"
                          >
                            <Icone className="mt-0.5 size-4 shrink-0" style={{ color: cam.cor }} aria-hidden />
                            <div className="min-w-0 flex-1">
                              <p className={`font-medium ${i.situacao === "cancelado" ? "line-through opacity-75" : ""}`}>
                                {i.titulo}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatarPeriodo(i.data_inicio, i.data_fim)}
                                {i.local ? ` · ${i.local}` : ""}
                              </p>
                            </div>
                            {i.qtd_pessoas ? <Badge variant="secondary">{i.qtd_pessoas}p</Badge> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </ScrollArea>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Detalhe de item clicado */}
      <DetalheItemCalendario
        item={itemDetalhe}
        temConflito={Boolean(itemDetalhe && itemDetalhe.origem === "evento" && conflitosIds.has(itemDetalhe.origem_id))}
        aoFechar={() => setItemDetalhe(null)}
        aoEditarAgenda={(dados) => {
          setItemDetalhe(null);
          setFormAgenda({
            aberto: true,
            inicio: dados.data_inicio,
            fim: dados.data_fim ?? dados.data_inicio,
            tipo: dados.tipo,
            edicao: dados,
          });
        }}
        aoMudar={recarregar}
      />

      {/* Drawer de criação/edição de item da agenda */}
      {formAgenda.aberto && (
        <FormAgendaDrawer
          key={formAgenda.edicao?.id ?? `${formAgenda.inicio}-${formAgenda.fim}-${formAgenda.tipo}`}
          aberto={formAgenda.aberto}
          dataInicioInicial={formAgenda.inicio}
          dataFimInicial={formAgenda.fim}
          tipoInicial={formAgenda.tipo}
          itemEdicao={formAgenda.edicao}
          aoFechar={() => setFormAgenda((p) => ({ ...p, aberto: false, edicao: null }))}
          aoSalvar={recarregar}
        />
      )}

      {/* Confirmação de arrastar e soltar */}
      <Dialog open={Boolean(movendoConfirmar)} onOpenChange={(v) => !v && setMovendoConfirmar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mover data no calendário</DialogTitle>
            <DialogDescription>
              {movendoConfirmar
                ? `Deseja mover "${movendoConfirmar.item.titulo}" para iniciar em ${formatarData(movendoConfirmar.destino)}? A alteração será registrada na auditoria.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovendoConfirmar(null)}>
              Cancelar
            </Button>
            <Button onClick={confirmarMover}>Confirmar alteração</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
