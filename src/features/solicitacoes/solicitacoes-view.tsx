"use client";
import {
  Ban,
  Bookmark,
  CheckCircle2,
  Clock,
  Columns3,
  Grid3X3,
  Layers,
  Loader,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Confirmar } from "@/components/comum/confirmar";
import { BotaoExportar } from "@/components/comum/exportar";
import { Indicador } from "@/components/comum/indicador";
import { Paginacao } from "@/components/comum/paginacao";
import { SeloAtrasada, StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { useSessao } from "@/components/layout/sessao-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { useParametrosUrl } from "@/hooks/use-url";
import { diasEntre, formatarData, hojeISO, MESES_CURTOS } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { formatarNumero, ROTULO_STATUS, ROTULO_TIPO_REGISTRO, ROTULO_TIPO_REGISTRO_CURTO } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { SolicitacaoResumo, StatusSolicitacao, TipoRegistro } from "@/lib/supabase/database.types";
import { pluralizar, termoBusca } from "@/lib/texto";
import { alterarStatusEmMassa, atribuirResponsavelEmMassa, excluirSolicitacaoLogico } from "./actions";
import type { DadosPaginaSolicitacoes } from "./carregar";
import { DrawerDetalheSolicitacao } from "./detalhe-solicitacao";
import { DrawerFormSolicitacao } from "./form-solicitacao";
import { ModalLoteSolicitacoes } from "./modal-lote";
import { ModoGradeSolicitacoes } from "./modo-grade";

type FiltroSalvo = { nome: string; qs: string };
const CHAVE_FILTROS = "diaca_filtros_salvos_v1";

function lerFiltrosSalvos(): FiltroSalvo[] {
  if (typeof window === "undefined") return [];
  try {
    const bruto = localStorage.getItem(CHAVE_FILTROS);
    return bruto ? (JSON.parse(bruto) as FiltroSalvo[]) : [];
  } catch {
    return [];
  }
}

function gravarFiltrosSalvos(lista: FiltroSalvo[]) {
  try {
    localStorage.setItem(CHAVE_FILTROS, JSON.stringify(lista));
  } catch {
    // Armazenamento indisponível no navegador
  }
}

type ColunaId = "numero" | "data" | "sei" | "solicitantes" | "evento" | "pessoas" | "tipo" | "status" | "responsavel";

const COLUNAS_PADRAO: Record<ColunaId, boolean> = {
  numero: true,
  data: true,
  sei: true,
  solicitantes: true,
  evento: true,
  pessoas: true,
  tipo: false,
  status: true,
  responsavel: true,
};

const ROTULO_COLUNA: Record<ColunaId, string> = {
  numero: "N°",
  data: "Data",
  sei: "Processo SEI",
  solicitantes: "Solicitante(s)",
  evento: "Evento / Descrição",
  pessoas: "Pessoas",
  tipo: "Tipo",
  status: "Status",
  responsavel: "Responsável",
};

function ChipsPessoas({ nomes }: { nomes: string | null }) {
  if (!nomes) return <span className="text-xs text-muted-foreground">—</span>;
  const lista = nomes.split(", ").filter(Boolean);
  const visiveis = lista.slice(0, 2);
  const resto = lista.length - visiveis.length;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {visiveis.map((n) => (
        <Badge key={n} variant="secondary" className="max-w-40 truncate font-normal">
          {n}
        </Badge>
      ))}
      {resto > 0 && (
        <Badge variant="outline" title={lista.slice(2).join(", ")}>
          +{resto}
        </Badge>
      )}
    </div>
  );
}

export function SolicitacoesView({ dados }: { dados: DadosPaginaSolicitacoes }) {
  const router = useRouter();
  const { pode } = useSessao();
  const { params, definir } = useParametrosUrl();
  const [busca, setBusca] = useState(dados.filtros.q);
  const [modoGrade, setModoGrade] = useState(false);
  const [compacto, setCompacto] = useState(false);
  const [colunas, setColunas] = useState<Record<ColunaId, boolean>>(COLUNAS_PADRAO);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [filtrosSalvos, setFiltrosSalvos] = useState<FiltroSalvo[]>(lerFiltrosSalvos);

  const [formAberto, setFormAberto] = useState(dados.abrirNovo && pode("escrever"));
  const [editando, setEditando] = useState<SolicitacaoResumo | null>(null);
  const [detalhe, setDetalhe] = useState<SolicitacaoResumo | null>(dados.detalheInicial);
  const [loteAberto, setLoteAberto] = useState(false);

  const mapaUsuarios = useMemo(
    () => Object.fromEntries(dados.usuarios.map((u) => [u.id, u.nome])),
    [dados.usuarios],
  );

  const tipoPadraoNovo: TipoRegistro =
    dados.tipoAtivo === "todos"
      ? dados.modo === "registros"
        ? "registro_documentacao"
        : "informacao_academica"
      : dados.tipoAtivo;

  const hoje = hojeISO();
  const rotaBase = dados.modo === "registros" ? "/registros" : "/solicitacoes";
  const recarregar = () => router.refresh();

  const colunasExport: ColunaExport<SolicitacaoResumo>[] = useMemo(
    () => [
      { titulo: "N°", valor: (s) => (s.numero ? String(s.numero).padStart(2, "0") : "") },
      { titulo: "Data", valor: (s) => formatarData(s.data_registro) },
      { titulo: "Processo SEI", valor: (s) => s.processo_sei },
      { titulo: "Solicitante(s)", valor: (s) => s.nomes ?? "" },
      { titulo: "Tipo", valor: (s) => ROTULO_TIPO_REGISTRO[s.tipo] },
      { titulo: "Evento", valor: (s) => s.evento_nome ?? "" },
      { titulo: "Descrição", valor: (s) => s.descricao },
      { titulo: "Pessoas", valor: (s) => s.quantidade_pessoas },
      { titulo: "Status", valor: (s) => ROTULO_STATUS[s.status] },
      { titulo: "Responsável", valor: (s) => (s.responsavel_id ? mapaUsuarios[s.responsavel_id] ?? "" : "") },
      { titulo: "Observações", valor: (s) => s.observacoes ?? "" },
    ],
    [mapaUsuarios],
  );

  const obterLinhasExport = async (): Promise<SolicitacaoResumo[]> => {
    if (selecionados.length > 0) {
      const set = new Set(selecionados);
      return dados.itens.filter((i) => set.has(i.id));
    }
    const supabase = createClient();
    let q = supabase.from("vw_solicitacoes_resumo").select("*").eq("ano", dados.exercicio).limit(5000);
    if (dados.tipoAtivo !== "todos") q = q.eq("tipo", dados.tipoAtivo);
    else if (dados.modo === "registros") {
      q = q.in("tipo", ["registro_documentacao", "registro_atividade_educacional", "analise_documentacao"]);
    }
    if (dados.filtros.mes) q = q.eq("mes", Number(dados.filtros.mes));
    if (dados.filtros.status) {
      if (dados.filtros.status === "cancelada") q = q.in("status", ["cancelada", "parcialmente_cancelada"]);
      else q = q.eq("status", dados.filtros.status as StatusSolicitacao);
    }
    if (dados.filtros.evento) q = q.eq("evento_id", dados.filtros.evento);
    if (dados.filtros.pessoa) q = q.contains("pessoa_ids", [dados.filtros.pessoa]);
    if (dados.filtros.sei) q = q.ilike("processo_sei", `%${dados.filtros.sei}%`);
    if (dados.filtros.responsavel) q = q.eq("responsavel_id", dados.filtros.responsavel);
    if (dados.filtros.de) q = q.gte("data_registro", dados.filtros.de);
    if (dados.filtros.ate) q = q.lte("data_registro", dados.filtros.ate);
    if (dados.filtros.q) q = q.ilike("busca", `%${termoBusca(dados.filtros.q)}%`);
    const { data, error } = await q.order("data_registro", { ascending: false });
    if (error) throw error;
    return data ?? [];
  };

  const todosNaPaginaSelecionados = dados.itens.length > 0 && dados.itens.every((i) => selecionados.includes(i.id));
  const alternarTodos = (marcar: boolean) => setSelecionados(marcar ? dados.itens.map((i) => i.id) : []);
  const alternarItem = (id: string, marcar: boolean) =>
    setSelecionados((p) => (marcar ? [...p, id] : p.filter((x) => x !== id)));

  const salvarFiltroAtual = () => {
    const qs = params.toString();
    if (!qs) {
      toast.info("Aplique ao menos um filtro antes de salvar.");
      return;
    }
    const nome = window.prompt("Nome para este filtro salvo:");
    if (!nome?.trim()) return;
    const novaLista = [...filtrosSalvos.filter((f) => f.nome !== nome.trim()), { nome: nome.trim(), qs }];
    setFiltrosSalvos(novaLista);
    gravarFiltrosSalvos(novaLista);
    toast.success(`Filtro "${nome.trim()}" salvo.`);
  };

  const hrefStatus = (st: string) => {
    const p = new URLSearchParams(params.toString());
    if (dados.filtros.status === st) p.delete("status");
    else p.set("status", st);
    p.delete("pagina");
    const qs = p.toString();
    return qs ? `${rotaBase}?${qs}` : rotaBase;
  };

  const celPad = compacto ? "py-1.5" : "py-2.5";

  return (
    <div className="space-y-4">
      <AtualizarAoMudar tabelas={["solicitacoes", "cancelamentos", "eventos"]} />

      <CabecalhoPagina
        titulo={dados.modo === "registros" ? "Registros acadêmicos" : "Solicitações"}
        descricao={
          dados.modo === "registros"
            ? `Certificados, atividades educacionais e análises de documentação · Exercício ${dados.exercicio}`
            : `Informação Acadêmica (eventos externos) · Exercício ${dados.exercicio}`
        }
        acoes={
          <>
            <BotaoExportar
              nome={`${dados.modo}-${dados.exercicio}`}
              colunas={colunasExport}
              obterLinhas={obterLinhasExport}
            />
            {pode("escrever") && (
              <>
                <Button
                  variant={modoGrade ? "default" : "outline"}
                  size="sm"
                  onClick={() => setModoGrade((v) => !v)}
                  aria-pressed={modoGrade}
                >
                  <Grid3X3 aria-hidden />
                  {modoGrade ? "Sair do modo grade" : "Modo grade"}
                </Button>
                {dados.modo === "solicitacoes" && (
                  <Button variant="outline" size="sm" onClick={() => setLoteAberto(true)}>
                    <Layers aria-hidden /> Lançar vários
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() => {
                    setEditando(null);
                    setFormAberto(true);
                  }}
                >
                  <Plus aria-hidden />
                  {dados.modo === "registros" ? "Novo registro" : "Nova solicitação"}
                </Button>
              </>
            )}
          </>
        }
      />

      {dados.modo === "registros" && (
        <Tabs value={dados.tipoAtivo} onValueChange={(v) => definir({ tipo: v })} className="nao-imprimir">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="registro_documentacao">
              Registro de Documentação ({dados.contagensTipos.registro_documentacao})
            </TabsTrigger>
            <TabsTrigger value="registro_atividade_educacional">
              Registro de Atividade Educacional ({dados.contagensTipos.registro_atividade_educacional})
            </TabsTrigger>
            <TabsTrigger value="analise_documentacao">
              Análise de Documentação ({dados.contagensTipos.analise_documentacao})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {/* Cartões clicáveis de status */}
      <div className="nao-imprimir grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador
          titulo="Pendentes"
          valor={formatarNumero(dados.contagensStatus.pendente)}
          icone={Clock}
          href={hrefStatus("pendente")}
          ativo={dados.filtros.status === "pendente"}
        />
        <Indicador
          titulo="Em andamento"
          valor={formatarNumero(dados.contagensStatus.em_andamento)}
          icone={Loader}
          href={hrefStatus("em_andamento")}
          ativo={dados.filtros.status === "em_andamento"}
        />
        <Indicador
          titulo="Entregues"
          valor={formatarNumero(dados.contagensStatus.entregue)}
          icone={CheckCircle2}
          href={hrefStatus("entregue")}
          ativo={dados.filtros.status === "entregue"}
        />
        <Indicador
          titulo="Canceladas / Parciais"
          valor={formatarNumero(dados.contagensStatus.cancelada)}
          icone={Ban}
          href={hrefStatus("cancelada")}
          ativo={dados.filtros.status === "cancelada"}
        />
      </div>

      {/* Barra de filtros */}
      <div className="nao-imprimir space-y-2 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="relative flex min-w-56 flex-1 items-center"
            onSubmit={(e) => {
              e.preventDefault();
              definir({ q: busca });
            }}
          >
            <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input
              placeholder="Buscar SEI, solicitante, evento ou descrição…"
              className="pl-8"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              aria-label="Buscar solicitações"
            />
          </form>

          <Select value={dados.filtros.mes || "todos"} onValueChange={(v) => definir({ mes: v })}>
            <SelectTrigger size="sm" className="w-28" aria-label="Mês">
              <SelectValue placeholder="Mês" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos meses</SelectItem>
              {MESES_CURTOS.map((m, idx) => (
                <SelectItem key={m} value={String(idx + 1)}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={dados.filtros.status || "todos"} onValueChange={(v) => definir({ status: v })}>
            <SelectTrigger size="sm" className="w-40" aria-label="Status">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos status</SelectItem>
              <SelectItem value="pendente">Pendente</SelectItem>
              <SelectItem value="em_andamento">Em andamento</SelectItem>
              <SelectItem value="entregue">Entregue</SelectItem>
              <SelectItem value="cancelada">Cancelada / Parcial</SelectItem>
            </SelectContent>
          </Select>

          <Select value={dados.filtros.responsavel || "todos"} onValueChange={(v) => definir({ responsavel: v })}>
            <SelectTrigger size="sm" className="w-40" aria-label="Responsável">
              <SelectValue placeholder="Responsável" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos responsáveis</SelectItem>
              {dados.usuarios.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={dados.filtros.ordem} onValueChange={(v) => definir({ ordem: v })}>
            <SelectTrigger size="sm" className="w-36" aria-label="Ordenação">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="data_desc">Mais recentes</SelectItem>
              <SelectItem value="data_asc">Mais antigas</SelectItem>
              <SelectItem value="numero">Por N°</SelectItem>
              <SelectItem value="pessoas">Mais pessoas</SelectItem>
              <SelectItem value="sei">Por SEI</SelectItem>
            </SelectContent>
          </Select>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Bookmark aria-hidden /> Filtros
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={salvarFiltroAtual}>Salvar filtro atual…</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Atalhos</DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => definir({ status: "pendente", mes: null, de: null, ate: null })}
              >
                Somente pendentes
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => definir({ mes: String(new Date().getMonth() + 1) })}>
                Mês corrente
              </DropdownMenuItem>
              {filtrosSalvos.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Salvos</DropdownMenuLabel>
                  {filtrosSalvos.map((f) => (
                    <DropdownMenuItem key={f.nome} onClick={() => router.push(`${rotaBase}?${f.qs}`)}>
                      {f.nome}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {!modoGrade && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <Columns3 aria-hidden /> Colunas
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Exibir colunas</DropdownMenuLabel>
                {(Object.keys(ROTULO_COLUNA) as ColunaId[]).map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c}
                    checked={colunas[c]}
                    onCheckedChange={(v) => setColunas((p) => ({ ...p, [c]: Boolean(v) }))}
                  >
                    {ROTULO_COLUNA[c]}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem checked={compacto} onCheckedChange={(v) => setCompacto(Boolean(v))}>
                  Densidade compacta
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">De</span>
            <Input
              type="date"
              className="h-7 w-36 text-xs"
              value={dados.filtros.de}
              onChange={(e) => definir({ de: e.target.value })}
              aria-label="Data inicial"
            />
            <span className="text-muted-foreground">até</span>
            <Input
              type="date"
              className="h-7 w-36 text-xs"
              value={dados.filtros.ate}
              onChange={(e) => definir({ ate: e.target.value })}
              aria-label="Data final"
            />
          </div>
          {(dados.filtros.q ||
            dados.filtros.mes ||
            dados.filtros.status ||
            dados.filtros.evento ||
            dados.filtros.pessoa ||
            dados.filtros.sei ||
            dados.filtros.responsavel ||
            dados.filtros.de ||
            dados.filtros.ate) && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setBusca("");
                definir({
                  q: null,
                  mes: null,
                  status: null,
                  evento: null,
                  pessoa: null,
                  sei: null,
                  responsavel: null,
                  de: null,
                  ate: null,
                });
              }}
            >
              Limpar filtros
            </Button>
          )}
        </div>
      </div>

      {/* Barra de seleção em massa */}
      {selecionados.length > 0 && !modoGrade && (
        <div className="nao-imprimir flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-accent/50 px-3 py-2 text-sm">
          <span className="tabular font-medium">{pluralizar(selecionados.length, "selecionada", "selecionadas")}</span>
          <div className="flex flex-wrap items-center gap-2">
            {pode("escrever") && (
              <>
                <Select
                  onValueChange={async (v) => {
                    const r = await alterarStatusEmMassa(selecionados, v as "pendente" | "em_andamento" | "entregue");
                    if (!r.ok) toast.error(r.erro);
                    else {
                      toast.success(`Status atualizado em ${r.dados} registro(s).`);
                      setSelecionados([]);
                      recarregar();
                    }
                  }}
                >
                  <SelectTrigger size="sm" className="w-40" aria-label="Alterar status em massa">
                    <SelectValue placeholder="Mudar status…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pendente">Pendente</SelectItem>
                    <SelectItem value="em_andamento">Em andamento</SelectItem>
                    <SelectItem value="entregue">Entregue</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  onValueChange={async (v) => {
                    const r = await atribuirResponsavelEmMassa(selecionados, v === "_" ? null : v);
                    if (!r.ok) toast.error(r.erro);
                    else {
                      toast.success(`Responsável atribuído em ${r.dados} registro(s).`);
                      setSelecionados([]);
                      recarregar();
                    }
                  }}
                >
                  <SelectTrigger size="sm" className="w-44" aria-label="Atribuir responsável em massa">
                    <SelectValue placeholder="Atribuir responsável…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_">Sem responsável</SelectItem>
                    {dados.usuarios.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}
            <Button variant="ghost" size="xs" onClick={() => setSelecionados([])}>
              Limpar seleção
            </Button>
          </div>
        </div>
      )}

      {/* Modo Grade ou Tabela Padrão */}
      {modoGrade ? (
        <ModoGradeSolicitacoes iniciais={dados.itens} tipoPadrao={tipoPadraoNovo} aoAtualizar={recarregar} />
      ) : dados.itens.length === 0 ? (
        <EstadoVazio
          titulo={dados.modo === "registros" ? "Nenhum registro acadêmico encontrado" : "Nenhuma solicitação encontrada"}
          descricao="Ajuste os filtros ou registre a primeira do período."
          acao={
            pode("escrever") ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditando(null);
                  setFormAberto(true);
                }}
              >
                <Plus aria-hidden /> Registrar a primeira
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow>
                <TableHead className="nao-imprimir w-10">
                  <Checkbox
                    checked={todosNaPaginaSelecionados}
                    onCheckedChange={(v) => alternarTodos(Boolean(v))}
                    aria-label="Selecionar todos desta página"
                  />
                </TableHead>
                {colunas.numero && <TableHead className="w-14">N°</TableHead>}
                {colunas.data && <TableHead>Data</TableHead>}
                {colunas.sei && <TableHead>SEI</TableHead>}
                {colunas.solicitantes && <TableHead>Solicitante(s)</TableHead>}
                {colunas.evento && <TableHead>Evento / Descrição</TableHead>}
                {colunas.pessoas && <TableHead className="text-right">Pessoas</TableHead>}
                {colunas.tipo && <TableHead>Tipo</TableHead>}
                {colunas.status && <TableHead>Status</TableHead>}
                {colunas.responsavel && <TableHead>Responsável</TableHead>}
                <TableHead className="nao-imprimir w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.itens.map((s) => {
                const diasPend = s.status === "pendente" ? diasEntre(s.data_registro, hoje) : 0;
                const atrasada = s.status === "pendente" && diasPend > dados.diasAlerta;
                return (
                  <TableRow key={s.id}>
                    <TableCell className={`nao-imprimir ${celPad}`}>
                      <Checkbox
                        checked={selecionados.includes(s.id)}
                        onCheckedChange={(v) => alternarItem(s.id, Boolean(v))}
                        aria-label={`Selecionar SEI ${s.processo_sei}`}
                      />
                    </TableCell>
                    {colunas.numero && (
                      <TableCell className={`tabular text-muted-foreground ${celPad}`}>
                        {s.numero ? String(s.numero).padStart(2, "0") : "—"}
                      </TableCell>
                    )}
                    {colunas.data && (
                      <TableCell className={`tabular whitespace-nowrap ${celPad}`}>
                        {formatarData(s.data_registro)}
                      </TableCell>
                    )}
                    {colunas.sei && (
                      <TableCell className={`tabular font-mono text-xs whitespace-nowrap ${celPad}`}>
                        <button
                          type="button"
                          onClick={() => setDetalhe(s)}
                          className="font-medium text-primary hover:underline"
                        >
                          {s.processo_sei}
                        </button>
                      </TableCell>
                    )}
                    {colunas.solicitantes && (
                      <TableCell className={celPad}>
                        <ChipsPessoas nomes={s.nomes} />
                      </TableCell>
                    )}
                    {colunas.evento && (
                      <TableCell className={`max-w-md ${celPad}`}>
                        <button type="button" onClick={() => setDetalhe(s)} className="text-left hover:underline">
                          <span className="line-clamp-2 text-sm">{s.evento_nome ?? s.descricao}</span>
                        </button>
                        {s.evento_nome && s.descricao !== s.evento_nome && (
                          <p className="line-clamp-1 text-xs text-muted-foreground">{s.descricao}</p>
                        )}
                      </TableCell>
                    )}
                    {colunas.pessoas && (
                      <TableCell className={`tabular text-right font-medium ${celPad}`}>{s.quantidade_pessoas}</TableCell>
                    )}
                    {colunas.tipo && (
                      <TableCell className={`text-xs text-muted-foreground ${celPad}`}>
                        {ROTULO_TIPO_REGISTRO_CURTO[s.tipo]}
                      </TableCell>
                    )}
                    {colunas.status && (
                      <TableCell className={celPad}>
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge status={s.status} />
                          {atrasada && <SeloAtrasada dias={diasPend} />}
                        </div>
                      </TableCell>
                    )}
                    {colunas.responsavel && (
                      <TableCell className={`text-xs text-muted-foreground ${celPad}`}>
                        {s.responsavel_id ? mapaUsuarios[s.responsavel_id] ?? "—" : "—"}
                      </TableCell>
                    )}
                    <TableCell className={`nao-imprimir ${celPad}`}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Ações para SEI ${s.processo_sei}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setDetalhe(s)}>Ver detalhes</DropdownMenuItem>
                          {pode("escrever") && (
                            <DropdownMenuItem
                              onClick={() => {
                                setEditando(s);
                                setFormAberto(true);
                              }}
                            >
                              <Pencil aria-hidden /> Editar
                            </DropdownMenuItem>
                          )}
                          {pode("escrever") && s.status !== "cancelada" && (
                            <DropdownMenuItem asChild>
                              <Link href={`/cancelamentos?novo=1&solicitacao=${s.id}`}>
                                <Ban aria-hidden /> Cancelar
                              </Link>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem asChild>
                            <Link href={`/processos?sei=${s.processo_sei}`}>Linha do tempo do SEI</Link>
                          </DropdownMenuItem>
                          {pode("excluir_logico") && (
                            <>
                              <DropdownMenuSeparator />
                              <Confirmar
                                titulo="Excluir solicitação"
                                descricao={`A solicitação SEI ${s.processo_sei} será removida logicamente (fica na auditoria).`}
                                pedirMotivo="Motivo da exclusão *"
                                textoConfirmar="Excluir"
                                aoConfirmar={async (motivo) => {
                                  const r = await excluirSolicitacaoLogico(s.id, motivo);
                                  if (!r.ok) toast.error(r.erro);
                                  else {
                                    toast.success("Solicitação excluída.");
                                    recarregar();
                                  }
                                }}
                                gatilho={
                                  <DropdownMenuItem
                                    onSelect={(e) => e.preventDefault()}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 aria-hidden /> Excluir
                                  </DropdownMenuItem>
                                }
                              />
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Paginacao
        total={dados.total}
        pagina={dados.pagina}
        porPagina={dados.porPagina}
        resumo={
          <>
            {pluralizar(dados.total, dados.modo === "registros" ? "registro" : "solicitação", dados.modo === "registros" ? "registros" : "solicitações")} ·{" "}
            <strong>{pluralizar(dados.totalPessoas, "pessoa", "pessoas")}</strong>
          </>
        }
      />

      <DrawerFormSolicitacao
        aberto={formAberto}
        solicitacao={editando}
        tipoPadrao={tipoPadraoNovo}
        eventoInicial={dados.eventoInicial}
        dataInicial={dados.dataInicial}
        usuarios={dados.usuarios}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
          if (dados.abrirNovo) definir({ novo: null, data: null }, { manterPagina: true });
        }}
        aoSalvar={recarregar}
      />

      <DrawerDetalheSolicitacao
        solicitacao={detalhe}
        diasAlerta={dados.diasAlerta}
        mapaUsuarios={mapaUsuarios}
        aoFechar={() => {
          setDetalhe(null);
          if (dados.detalheInicial) definir({ ver: null }, { manterPagina: true });
        }}
        aoEditar={(s) => {
          setDetalhe(null);
          setEditando(s);
          setFormAberto(true);
        }}
        aoMudar={recarregar}
      />

      <ModalLoteSolicitacoes
        aberto={loteAberto}
        tipoPadrao={tipoPadraoNovo}
        aoFechar={() => setLoteAberto(false)}
        aoConcluir={recarregar}
      />
    </div>
  );
}
