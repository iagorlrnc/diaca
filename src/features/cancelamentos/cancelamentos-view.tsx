"use client";
import { Ban, MoreHorizontal, Percent, Plus, RotateCcw, Search, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Confirmar } from "@/components/comum/confirmar";
import { BotaoExportar } from "@/components/comum/exportar";
import { AbaHistorico } from "@/components/comum/historico";
import { Indicador } from "@/components/comum/indicador";
import { Paginacao } from "@/components/comum/paginacao";
import { SeloSituacao } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { useSessao } from "@/components/layout/sessao-context";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PainelAnexos } from "@/features/anexos/painel-anexos";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarData, MESES_CURTOS } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { formatarNumero } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { CancelamentoResumo, SolicitacaoResumo } from "@/lib/supabase/database.types";
import { pluralizar, termoBusca } from "@/lib/texto";
import { desfazerCancelamento, excluirCancelamentoLogico } from "./actions";
import { ModalCancelamento } from "./modal-cancelamento";

export function CancelamentosView({
  itens,
  total,
  totalPessoas,
  pagina,
  porPagina,
  exercicio,
  indicadores,
  motivos,
  usuarios,
  solicitacaoInicial,
  abrirNovo,
  filtros,
}: {
  itens: CancelamentoResumo[];
  total: number;
  totalPessoas: number;
  pagina: number;
  porPagina: number;
  exercicio: number;
  indicadores: { registros: number; pessoas: number; motivoMaisFrequente: string; taxaCancelamento: number };
  motivos: { id: number; nome: string }[];
  usuarios: { id: string; nome: string }[];
  solicitacaoInicial: SolicitacaoResumo | null;
  abrirNovo: boolean;
  filtros: { q: string; mes: string; motivo: string; situacao: string; de: string; ate: string; sei: string };
}) {
  const router = useRouter();
  const { pode } = useSessao();
  const { definir } = useParametrosUrl();
  const [busca, setBusca] = useState(filtros.q);
  const [modalAberto, setModalAberto] = useState(abrirNovo && pode("escrever"));
  const [detalhe, setDetalhe] = useState<CancelamentoResumo | null>(null);

  const mapaUsuarios = useMemo(() => Object.fromEntries(usuarios.map((u) => [u.id, u.nome])), [usuarios]);
  const recarregar = () => router.refresh();

  const colunasExport: ColunaExport<CancelamentoResumo>[] = useMemo(
    () => [
      { titulo: "Data", valor: (c) => formatarData(c.data_cancelamento) },
      { titulo: "Processo SEI", valor: (c) => c.processo_sei },
      { titulo: "Evento", valor: (c) => c.evento_nome ?? "" },
      { titulo: "Pessoas canceladas", valor: (c) => c.quantidade_pessoas },
      { titulo: "Nomes", valor: (c) => c.nomes_cancelados ?? "" },
      { titulo: "Motivo", valor: (c) => c.motivo_nome ?? "" },
      { titulo: "Detalhe", valor: (c) => c.motivo_detalhe ?? "" },
      { titulo: "Solicitado por", valor: (c) => c.solicitado_por ?? "" },
      { titulo: "Registrado por", valor: (c) => (c.created_by ? mapaUsuarios[c.created_by] ?? "" : "") },
      { titulo: "Situação", valor: (c) => (c.desfeito_em ? "Desfeito" : "Ativo") },
    ],
    [mapaUsuarios],
  );

  const obterExport = async () => {
    const supabase = createClient();
    let q = supabase
      .from("vw_cancelamentos_resumo")
      .select("*")
      .gte("data_cancelamento", `${exercicio}-01-01`)
      .lte("data_cancelamento", `${exercicio}-12-31`)
      .order("data_cancelamento", { ascending: false })
      .limit(5000);
    if (filtros.situacao === "ativos") q = q.is("desfeito_em", null);
    else if (filtros.situacao === "desfeitos") q = q.not("desfeito_em", "is", null);
    if (filtros.motivo) q = q.eq("motivo_id", Number(filtros.motivo));
    if (filtros.q) q = q.ilike("busca", `%${termoBusca(filtros.q)}%`);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  };

  return (
    <div className="space-y-4">
      <AtualizarAoMudar tabelas={["cancelamentos", "solicitacoes"]} />

      <CabecalhoPagina
        titulo="Cancelamentos"
        descricao={`Registro e histórico de cancelamentos · Exercício ${exercicio}`}
        acoes={
          <>
            <BotaoExportar nome={`cancelamentos-${exercicio}`} colunas={colunasExport} obterLinhas={obterExport} />
            {pode("escrever") && (
              <Button size="sm" onClick={() => setModalAberto(true)}>
                <Plus aria-hidden /> Novo cancelamento
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador titulo="Cancelamentos no período" valor={formatarNumero(indicadores.registros)} icone={Ban} />
        <Indicador titulo="Pessoas canceladas" valor={formatarNumero(indicadores.pessoas)} icone={Users} />
        <Indicador
          titulo="Taxa de cancelamento"
          valor={`${indicadores.taxaCancelamento.toFixed(1).replace(".", ",")}%`}
          detalhe="Canceladas ÷ Informação Acadêmica"
          icone={Percent}
        />
        <Indicador titulo="Motivo mais frequente" valor={<span className="text-base">{indicadores.motivoMaisFrequente}</span>} />
      </div>

      <div className="nao-imprimir flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <form
          className="relative flex min-w-52 flex-1 items-center"
          onSubmit={(e) => {
            e.preventDefault();
            definir({ q: busca });
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            placeholder="Buscar SEI, evento, pessoa ou solicitante…"
            className="pl-8"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar cancelamentos"
          />
        </form>

        <Select value={filtros.mes || "todos"} onValueChange={(v) => definir({ mes: v })}>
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

        <Select value={filtros.motivo || "todos"} onValueChange={(v) => definir({ motivo: v })}>
          <SelectTrigger size="sm" className="w-48" aria-label="Motivo">
            <SelectValue placeholder="Motivo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os motivos</SelectItem>
            {motivos.map((m) => (
              <SelectItem key={m.id} value={String(m.id)}>
                {m.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filtros.situacao} onValueChange={(v) => definir({ situacao: v })}>
          <SelectTrigger size="sm" className="w-32" aria-label="Situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="desfeitos">Desfeitos</SelectItem>
            <SelectItem value="todos">Todos</SelectItem>
          </SelectContent>
        </Select>

        {(filtros.q || filtros.mes || filtros.motivo || filtros.situacao !== "ativos" || filtros.de || filtros.ate) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setBusca("");
              definir({ q: null, mes: null, motivo: null, situacao: null, de: null, ate: null, sei: null });
            }}
          >
            Limpar
          </Button>
        )}
      </div>

      {itens.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum cancelamento encontrado"
          descricao="Nenhum cancelamento corresponde aos filtros selecionados."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>SEI</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead>Pessoas canceladas</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Solicitado por</TableHead>
                <TableHead>Registrado por</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="nao-imprimir w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map((c) => (
                <TableRow key={c.id} className={c.desfeito_em ? "opacity-65" : ""}>
                  <TableCell className="tabular whitespace-nowrap">{formatarData(c.data_cancelamento)}</TableCell>
                  <TableCell className="tabular font-mono text-xs whitespace-nowrap">
                    <Link href={`/processos?sei=${c.processo_sei}`} className="font-medium text-primary hover:underline">
                      {c.processo_sei}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-xs truncate">
                    {c.evento_id ? (
                      <Link href={`/eventos?ver=${c.evento_id}`} className="hover:underline">
                        {c.evento_nome}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="tabular font-medium">{c.quantidade_pessoas}</span>
                    {c.nomes_cancelados && (
                      <p className="max-w-xs truncate text-xs text-muted-foreground" title={c.nomes_cancelados}>
                        {c.nomes_cancelados}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {c.motivo_nome ?? "—"}
                    {c.motivo_detalhe && <p className="text-muted-foreground">{c.motivo_detalhe}</p>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{c.solicitado_por || "—"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {c.created_by ? mapaUsuarios[c.created_by] ?? "—" : "—"}
                  </TableCell>
                  <TableCell>
                    <SeloSituacao ativo={!c.desfeito_em} />
                  </TableCell>
                  <TableCell className="nao-imprimir">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Ações para cancelamento SEI ${c.processo_sei}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setDetalhe(c)}>Ver detalhes e anexos</DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/solicitacoes?ver=${c.solicitacao_id}`}>Ver solicitação original</Link>
                        </DropdownMenuItem>
                        {pode("desfazer_cancelamento") && !c.desfeito_em && (
                          <Confirmar
                            titulo="Desfazer cancelamento"
                            descricao="Os participantes serão reativados e o status da solicitação será recalculado automaticamente."
                            textoConfirmar="Desfazer cancelamento"
                            aoConfirmar={async () => {
                              const r = await desfazerCancelamento(c.id);
                              if (!r.ok) toast.error(r.erro);
                              else {
                                toast.success("Cancelamento desfeito.");
                                recarregar();
                              }
                            }}
                            gatilho={
                              <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                <RotateCcw aria-hidden /> Desfazer cancelamento
                              </DropdownMenuItem>
                            }
                          />
                        )}
                        {pode("excluir_logico") && (
                          <>
                            <DropdownMenuSeparator />
                            <Confirmar
                              titulo="Excluir cancelamento"
                              descricao="O cancelamento será removido logicamente e registrado na auditoria."
                              pedirMotivo="Motivo da exclusão *"
                              textoConfirmar="Excluir"
                              aoConfirmar={async (motivo) => {
                                const r = await excluirCancelamentoLogico(c.id, motivo);
                                if (!r.ok) toast.error(r.erro);
                                else {
                                  toast.success("Cancelamento excluído.");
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
              ))}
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
            {pluralizar(total, "cancelamento", "cancelamentos")} ·{" "}
            <strong>{pluralizar(totalPessoas, "pessoa", "pessoas")}</strong>
          </>
        }
      />

      {modalAberto && (
        <ModalCancelamento
          aberto={modalAberto}
          solicitacaoInicial={solicitacaoInicial}
          motivos={motivos}
          aoFechar={() => {
            setModalAberto(false);
            if (abrirNovo) definir({ novo: null, solicitacao: null }, { manterPagina: true });
          }}
          aoConcluir={recarregar}
        />
      )}

      <Sheet open={Boolean(detalhe)} onOpenChange={(v) => !v && setDetalhe(null)}>
        <SheetContent className="w-full sm:max-w-xl">
          {detalhe && (
            <>
              <SheetHeader>
                <SheetTitle className="tabular">Cancelamento · SEI {detalhe.processo_sei}</SheetTitle>
                <SheetDescription>Registrado em {formatarData(detalhe.data_cancelamento)}</SheetDescription>
              </SheetHeader>
              <Tabs defaultValue="resumo" className="flex min-h-0 flex-1 flex-col px-4 pb-4">
                <TabsList className="w-full justify-start">
                  <TabsTrigger value="resumo">Resumo</TabsTrigger>
                  <TabsTrigger value="anexos">Anexos</TabsTrigger>
                  <TabsTrigger value="historico">Histórico</TabsTrigger>
                </TabsList>
                <ScrollArea className="mt-3 flex-1 pr-2">
                  <TabsContent value="resumo">
                    <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-muted-foreground">Pessoas canceladas</dt>
                        <dd className="tabular font-medium">{detalhe.quantidade_pessoas}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Situação</dt>
                        <dd>
                          <SeloSituacao ativo={!detalhe.desfeito_em} />
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Nomes</dt>
                        <dd>{detalhe.nomes_cancelados || "—"}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Motivo</dt>
                        <dd>
                          {detalhe.motivo_nome ?? "—"}
                          {detalhe.motivo_detalhe ? ` — ${detalhe.motivo_detalhe}` : ""}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Solicitado por</dt>
                        <dd>{detalhe.solicitado_por || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Evento</dt>
                        <dd>{detalhe.evento_nome || "—"}</dd>
                      </div>
                      {detalhe.observacoes && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-muted-foreground">Observações</dt>
                          <dd className="whitespace-pre-wrap">{detalhe.observacoes}</dd>
                        </div>
                      )}
                    </dl>
                  </TabsContent>
                  <TabsContent value="anexos">
                    <PainelAnexos entidade="cancelamento" entidadeId={detalhe.id} />
                  </TabsContent>
                  <TabsContent value="historico">
                    <AbaHistorico tabela="cancelamentos" registroId={detalhe.id} />
                  </TabsContent>
                </ScrollArea>
              </Tabs>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
