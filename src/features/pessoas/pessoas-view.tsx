"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, GitMerge, MoreHorizontal, Pencil, Plus, Search, Trash2, UserCheck, UserX } from "lucide-react";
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
import { SeletorPessoaUnica, type PessoaOpcao } from "@/components/comum/seletor-pessoa";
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
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarData, formatarPeriodo } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import { opcoes, ROTULO_TIPO_PESSOA, ROTULO_TIPO_REGISTRO_CURTO } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { PessoaResumo, TipoPessoa } from "@/lib/supabase/database.types";
import { pluralizar, termoBusca } from "@/lib/texto";
import { alternarAtivoPessoa, excluirPessoaDefinitivo, fundirPessoas, salvarPessoa } from "./actions";
import { pessoaSchema } from "./schemas";

type ParSimilar = { pessoa_a: string; nome_a: string; pessoa_b: string; nome_b: string; similaridade: number };

const COLUNAS_EXPORT: ColunaExport<PessoaResumo>[] = [
  { titulo: "Nome", valor: (p) => p.nome },
  { titulo: "Tipo", valor: (p) => ROTULO_TIPO_PESSOA[p.tipo] },
  { titulo: "Cargo", valor: (p) => p.cargo },
  { titulo: "Lotação", valor: (p) => p.lotacao },
  { titulo: "E-mail", valor: (p) => p.email },
  { titulo: "Telefone", valor: (p) => p.telefone },
  { titulo: "Participações", valor: (p) => p.qtd_participacoes },
  { titulo: "Ativas", valor: (p) => p.qtd_ativas },
  { titulo: "Canceladas", valor: (p) => p.qtd_canceladas },
  { titulo: "Última participação", valor: (p) => (p.ultima_participacao ? formatarData(p.ultima_participacao) : "") },
  { titulo: "Situação", valor: (p) => (p.ativo ? "Ativo" : "Inativo") },
];

type FormValores = {
  id?: string;
  nome: string;
  tipo: TipoPessoa;
  cargo: string;
  lotacao: string;
  email: string;
  telefone: string;
  ativo: boolean;
  observacoes: string;
};

function DrawerFormularioPessoa({
  aberto,
  pessoa,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  pessoa: PessoaResumo | null;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const form = useForm<FormValores>({
    resolver: zodResolver(pessoaSchema) as never,
    values: pessoa
      ? {
          id: pessoa.id,
          nome: pessoa.nome,
          tipo: pessoa.tipo,
          cargo: pessoa.cargo ?? "",
          lotacao: pessoa.lotacao ?? "",
          email: pessoa.email ?? "",
          telefone: pessoa.telefone ?? "",
          ativo: pessoa.ativo,
          observacoes: pessoa.observacoes ?? "",
        }
      : {
          nome: "",
          tipo: "servidor",
          cargo: "",
          lotacao: "",
          email: "",
          telefone: "",
          ativo: true,
          observacoes: "",
        },
  });

  const enviar = form.handleSubmit(async (valores) => {
    const r = await salvarPessoa(valores);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(pessoa ? "Cadastro atualizado." : "Pessoa cadastrada.");
    aoSalvar();
    aoFechar();
  });

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{pessoa ? "Editar pessoa" : "Nova pessoa"}</SheetTitle>
          <SheetDescription>Solicitante, instrutor ou autoridade. Guarde apenas dados mínimos (LGPD).</SheetDescription>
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
                <Label htmlFor="p-nome">Nome completo *</Label>
                <Input id="p-nome" {...form.register("nome")} autoFocus />
                {form.formState.errors.nome && <p className="text-xs text-destructive">{form.formState.errors.nome.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-tipo">Tipo *</Label>
                <Controller
                  control={form.control}
                  name="tipo"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="p-tipo">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {opcoes(ROTULO_TIPO_PESSOA).map((o) => (
                          <SelectItem key={o.valor} value={o.valor}>
                            {o.rotulo}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p-cargo">Cargo</Label>
                  <Input id="p-cargo" {...form.register("cargo")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-lotacao">Lotação</Label>
                  <Input id="p-lotacao" {...form.register("lotacao")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="p-email">E-mail</Label>
                  <Input id="p-email" type="email" {...form.register("email")} />
                  {form.formState.errors.email && <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="p-tel">Telefone</Label>
                  <Input id="p-tel" {...form.register("telefone")} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-obs">Observações</Label>
                <Textarea id="p-obs" rows={3} {...form.register("observacoes")} />
              </div>
              {pessoa && (
                <div className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <Label htmlFor="p-ativo">Cadastro ativo</Label>
                    <p className="text-xs text-muted-foreground">Cadastros inativos não aparecem nas buscas de novos lançamentos.</p>
                  </div>
                  <Controller
                    control={form.control}
                    name="ativo"
                    render={({ field }) => <Switch id="p-ativo" checked={field.value} onCheckedChange={field.onChange} />}
                  />
                </div>
              )}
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

function DrawerDetalhePessoa({
  pessoa,
  aoFechar,
  aoEditar,
  aoFundir,
}: {
  pessoa: PessoaResumo | null;
  aoFechar: () => void;
  aoEditar: (p: PessoaResumo) => void;
  aoFundir: (p: PessoaResumo) => void;
}) {
  const { pode } = useSessao();
  const { data: participacoes = [], isLoading } = useQuery({
    queryKey: ["pessoa-participacoes", pessoa?.id],
    enabled: Boolean(pessoa?.id),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vw_participacoes")
        .select("*")
        .eq("pessoa_id", pessoa!.id)
        .order("data_registro", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <Sheet open={Boolean(pessoa)} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-2xl">
        {pessoa && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <SheetTitle>{pessoa.nome}</SheetTitle>
                <Badge variant="secondary">{ROTULO_TIPO_PESSOA[pessoa.tipo]}</Badge>
                {!pessoa.ativo && <Badge variant="outline">Inativo</Badge>}
              </div>
              <SheetDescription>
                {[pessoa.cargo, pessoa.lotacao].filter(Boolean).join(" · ") || "Sem cargo ou lotação informados"}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-wrap gap-2 px-4">
              {pode("escrever") && (
                <Button size="sm" variant="outline" onClick={() => aoEditar(pessoa)}>
                  <Pencil aria-hidden /> Editar
                </Button>
              )}
              {pode("fundir_cadastros") && (
                <Button size="sm" variant="outline" onClick={() => aoFundir(pessoa)}>
                  <GitMerge aria-hidden /> Fundir cadastro
                </Button>
              )}
              <Button size="sm" variant="outline" asChild>
                <Link href={`/solicitacoes?pessoa=${pessoa.id}`}>Ver solicitações</Link>
              </Button>
            </div>
            <Tabs defaultValue="resumo" className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <TabsList className="w-full justify-start">
                <TabsTrigger value="resumo">Resumo</TabsTrigger>
                <TabsTrigger value="participacoes">Participações ({pessoa.qtd_participacoes})</TabsTrigger>
                <TabsTrigger value="anexos">Anexos</TabsTrigger>
                <TabsTrigger value="historico">Histórico</TabsTrigger>
              </TabsList>
              <ScrollArea className="mt-3 flex-1 pr-2">
                <TabsContent value="resumo" className="space-y-4">
                  <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">E-mail</dt>
                      <dd>{pessoa.email || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Telefone</dt>
                      <dd>{pessoa.telefone || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Participações ativas / total</dt>
                      <dd className="tabular font-medium">
                        {pessoa.qtd_ativas} ativas · {pessoa.qtd_canceladas} canceladas · {pessoa.qtd_participacoes} total
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Última participação</dt>
                      <dd className="tabular">{formatarData(pessoa.ultima_participacao)}</dd>
                    </div>
                    {pessoa.observacoes && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Observações</dt>
                        <dd className="whitespace-pre-wrap">{pessoa.observacoes}</dd>
                      </div>
                    )}
                  </dl>
                </TabsContent>
                <TabsContent value="participacoes">
                  {isLoading ? (
                    <p className="text-sm text-muted-foreground">Carregando participações…</p>
                  ) : participacoes.length === 0 ? (
                    <EstadoVazio titulo="Sem participações registradas" />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>SEI</TableHead>
                          <TableHead>Evento / Tipo</TableHead>
                          <TableHead>Situação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {participacoes.map((p) => (
                          <TableRow key={p.participante_id}>
                            <TableCell className="tabular whitespace-nowrap">{formatarData(p.data_registro)}</TableCell>
                            <TableCell className="tabular font-mono text-xs">
                              <Link href={`/processos?sei=${p.processo_sei}`} className="text-primary underline-offset-4 hover:underline">
                                {p.processo_sei}
                              </Link>
                            </TableCell>
                            <TableCell>
                              {p.evento_id ? (
                                <Link href={`/eventos?ver=${p.evento_id}`} className="font-medium hover:underline">
                                  {p.evento_nome}
                                </Link>
                              ) : (
                                <span>{ROTULO_TIPO_REGISTRO_CURTO[p.tipo]}</span>
                              )}
                              {p.evento_inicio && (
                                <p className="text-xs text-muted-foreground">{formatarPeriodo(p.evento_inicio, p.evento_fim)}</p>
                              )}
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
                <TabsContent value="anexos">
                  <PainelAnexos entidade="pessoa" entidadeId={pessoa.id} />
                </TabsContent>
                <TabsContent value="historico">
                  <AbaHistorico tabela="pessoas" registroId={pessoa.id} />
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ModalFusaoPessoas({
  aberto,
  aoFechar,
  similares,
  pessoaInicial,
  aoConcluir,
}: {
  aberto: boolean;
  aoFechar: () => void;
  similares: ParSimilar[];
  pessoaInicial: PessoaOpcao | null;
  aoConcluir: () => void;
}) {
  const [manter, setManter] = useState<PessoaOpcao | null>(pessoaInicial);
  const [remover, setRemover] = useState<PessoaOpcao | null>(null);
  const [fundindo, setFundindo] = useState(false);

  const executarFusao = async (idManter: string, idRemover: string) => {
    setFundindo(true);
    const r = await fundirPessoas(idManter, idRemover);
    setFundindo(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success("Cadastros fundidos. Todas as participações e atendimentos foram preservados.");
    setRemover(null);
    aoConcluir();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Fundir cadastros duplicados</DialogTitle>
          <DialogDescription>
            Todas as participações, cancelamentos, atendimentos e anexos da pessoa removida são transferidos para a pessoa mantida.
          </DialogDescription>
        </DialogHeader>

        {similares.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Sugestões por similaridade ({similares.length})</p>
            <ScrollArea className="max-h-44 rounded-md border">
              <ul className="divide-y">
                {similares.map((s) => (
                  <li key={`${s.pessoa_a}-${s.pessoa_b}`} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">{s.nome_a}</p>
                      <p className="text-xs text-muted-foreground">
                        parecido com <span className="text-foreground">{s.nome_b}</span> ({Math.round(s.similaridade * 100)}%)
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setManter({ id: s.pessoa_a, nome: s.nome_a, tipo: "servidor" });
                        setRemover({ id: s.pessoa_b, nome: s.nome_b, tipo: "servidor" });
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
            <Label>Manter (cadastro principal)</Label>
            <SeletorPessoaUnica valor={manter} aoMudar={setManter} permitirCriar={false} />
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
            <SeletorPessoaUnica valor={remover} aoMudar={setRemover} permitirCriar={false} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
          <Button
            disabled={fundindo || !manter || !remover || manter.id === remover.id}
            onClick={() => manter && remover && executarFusao(manter.id, remover.id)}
          >
            {fundindo ? "Fundindo…" : "Confirmar fusão"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PessoasView({
  pessoas,
  total,
  pagina,
  porPagina,
  similares,
  detalheInicial,
  abrirNovo,
  filtros,
}: {
  pessoas: PessoaResumo[];
  total: number;
  pagina: number;
  porPagina: number;
  similares: ParSimilar[];
  detalheInicial: PessoaResumo | null;
  abrirNovo: boolean;
  filtros: { q: string; tipo: string; situacao: string; ordem: string };
}) {
  const router = useRouter();
  const { pode } = useSessao();
  const { definir } = useParametrosUrl();
  const [busca, setBusca] = useState(filtros.q);
  const [formAberto, setFormAberto] = useState(abrirNovo && pode("escrever"));
  const [editando, setEditando] = useState<PessoaResumo | null>(null);
  const [detalhe, setDetalhe] = useState<PessoaResumo | null>(detalheInicial);
  const [fusaoAberta, setFusaoAberta] = useState(false);
  const [fusaoInicial, setFusaoInicial] = useState<PessoaOpcao | null>(null);

  const recarregar = () => router.refresh();

  const obterTodasParaExportar = async (): Promise<PessoaResumo[]> => {
    const supabase = createClient();
    let q = supabase.from("vw_pessoas_resumo").select("*").order("nome").limit(5000);
    if (filtros.q) q = q.ilike("nome_busca", `%${termoBusca(filtros.q)}%`);
    if (filtros.tipo) q = q.eq("tipo", filtros.tipo as TipoPessoa);
    if (filtros.situacao === "ativos") q = q.eq("ativo", true);
    else if (filtros.situacao === "inativos") q = q.eq("ativo", false);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  };

  return (
    <div className="space-y-4">
      <CabecalhoPagina
        titulo="Pessoas"
        descricao="Cadastro de solicitantes, instrutores e autoridades com histórico de participações."
        acoes={
          <>
            <BotaoExportar nome="pessoas-diaca" colunas={COLUNAS_EXPORT} obterLinhas={obterTodasParaExportar} />
            {pode("fundir_cadastros") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFusaoInicial(null);
                  setFusaoAberta(true);
                }}
              >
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
                <Plus aria-hidden />
                Nova pessoa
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
            placeholder="Buscar por nome (sem acento)…"
            className="pl-8"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar pessoa por nome"
          />
        </form>
        <Select value={filtros.tipo || "todos"} onValueChange={(v) => definir({ tipo: v })}>
          <SelectTrigger size="sm" className="w-44" aria-label="Tipo">
            <SelectValue placeholder="Todos os tipos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            {opcoes(ROTULO_TIPO_PESSOA).map((o) => (
              <SelectItem key={o.valor} value={o.valor}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtros.situacao} onValueChange={(v) => definir({ situacao: v })}>
          <SelectTrigger size="sm" className="w-32" aria-label="Situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ativos">Ativas</SelectItem>
            <SelectItem value="inativos">Inativas</SelectItem>
            <SelectItem value="todos">Todas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filtros.ordem} onValueChange={(v) => definir({ ordem: v })}>
          <SelectTrigger size="sm" className="w-44" aria-label="Ordenação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nome">Ordem alfabética</SelectItem>
            <SelectItem value="participacoes">Mais participações</SelectItem>
            <SelectItem value="recente">Participação recente</SelectItem>
          </SelectContent>
        </Select>
        {(filtros.q || filtros.tipo || filtros.situacao !== "ativos") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setBusca("");
              definir({ q: null, tipo: null, situacao: null, ordem: null });
            }}
          >
            Limpar
          </Button>
        )}
      </div>

      {pessoas.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma pessoa encontrada"
          descricao="Ajuste os filtros ou cadastre a primeira pessoa."
          acao={
            pode("escrever") ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditando(null);
                  setFormAberto(true);
                }}
              >
                <Plus aria-hidden /> Cadastrar pessoa
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Cargo / Lotação</TableHead>
                <TableHead className="text-right">Participações</TableHead>
                <TableHead>Última</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="nao-imprimir w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pessoas.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => setDetalhe(p)}
                      className="text-left font-medium hover:text-primary hover:underline"
                    >
                      {p.nome}
                    </button>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{ROTULO_TIPO_PESSOA[p.tipo]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-56 truncate text-muted-foreground">
                    {[p.cargo, p.lotacao].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="tabular text-right">
                    <span className="font-medium">{p.qtd_ativas}</span>
                    <span className="text-xs text-muted-foreground"> / {p.qtd_participacoes}</span>
                  </TableCell>
                  <TableCell className="tabular whitespace-nowrap text-muted-foreground">
                    {formatarData(p.ultima_participacao)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={p.ativo ? "outline" : "secondary"}>{p.ativo ? "Ativo" : "Inativo"}</Badge>
                  </TableCell>
                  <TableCell className="nao-imprimir">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Ações para ${p.nome}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setDetalhe(p)}>Ver detalhes</DropdownMenuItem>
                        {pode("escrever") && (
                          <DropdownMenuItem
                            onClick={() => {
                              setEditando(p);
                              setFormAberto(true);
                            }}
                          >
                            <Pencil aria-hidden /> Editar
                          </DropdownMenuItem>
                        )}
                        {pode("fundir_cadastros") && (
                          <DropdownMenuItem
                            onClick={() => {
                              setFusaoInicial({ id: p.id, nome: p.nome, tipo: p.tipo });
                              setFusaoAberta(true);
                            }}
                          >
                            <GitMerge aria-hidden /> Fundir com outro
                          </DropdownMenuItem>
                        )}
                        {pode("escrever") && (
                          <DropdownMenuItem
                            onClick={async () => {
                              const r = await alternarAtivoPessoa(p.id, !p.ativo);
                              if (!r.ok) toast.error(r.erro);
                              else {
                                toast.success(p.ativo ? "Cadastro desativado." : "Cadastro reativado.");
                                recarregar();
                              }
                            }}
                          >
                            {p.ativo ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
                            {p.ativo ? "Desativar" : "Reativar"}
                          </DropdownMenuItem>
                        )}
                        {pode("exclusao_definitiva") && p.qtd_participacoes === 0 && (
                          <>
                            <DropdownMenuSeparator />
                            <Confirmar
                              titulo="Excluir pessoa definitivamente"
                              descricao={`O cadastro "${p.nome}" será apagado permanentemente.`}
                              textoConfirmar="Excluir"
                              aoConfirmar={async () => {
                                const r = await excluirPessoaDefinitivo(p.id);
                                if (!r.ok) toast.error(r.erro);
                                else {
                                  toast.success("Cadastro excluído.");
                                  recarregar();
                                }
                              }}
                              gatilho={
                                <DropdownMenuItem
                                  onSelect={(e) => e.preventDefault()}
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
        resumo={pluralizar(total, "pessoa encontrada", "pessoas encontradas")}
      />

      <DrawerFormularioPessoa
        aberto={formAberto}
        pessoa={editando}
        aoFechar={() => {
          setFormAberto(false);
          setEditando(null);
          if (abrirNovo) definir({ novo: null }, { manterPagina: true });
        }}
        aoSalvar={recarregar}
      />

      <DrawerDetalhePessoa
        pessoa={detalhe}
        aoFechar={() => {
          setDetalhe(null);
          if (detalheInicial) definir({ ver: null }, { manterPagina: true });
        }}
        aoEditar={(p) => {
          setDetalhe(null);
          setEditando(p);
          setFormAberto(true);
        }}
        aoFundir={(p) => {
          setDetalhe(null);
          setFusaoInicial({ id: p.id, nome: p.nome, tipo: p.tipo });
          setFusaoAberta(true);
        }}
      />

      {fusaoAberta && (
        <ModalFusaoPessoas
          aberto={fusaoAberta}
          aoFechar={() => setFusaoAberta(false)}
          similares={similares}
          pessoaInicial={fusaoInicial}
          aoConcluir={() => {
            setFusaoAberta(false);
            recarregar();
          }}
        />
      )}
    </div>
  );
}
