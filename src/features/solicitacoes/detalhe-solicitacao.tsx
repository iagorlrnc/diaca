"use client";
import { useQuery } from "@tanstack/react-query";
import { Ban, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Confirmar } from "@/components/comum/confirmar";
import { AbaHistorico } from "@/components/comum/historico";
import { SeloAtrasada, SeloSituacao, StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { useSessao } from "@/components/layout/sessao-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PainelAnexos } from "@/features/anexos/painel-anexos";
import { diasEntre, formatarData, formatarDataHora, formatarPeriodo, hojeISO } from "@/lib/datas";
import { ROTULO_STATUS, ROTULO_TIPO_PESSOA, ROTULO_TIPO_REGISTRO } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { SolicitacaoResumo } from "@/lib/supabase/database.types";
import { excluirSolicitacaoLogico } from "./actions";

export function DrawerDetalheSolicitacao({
  solicitacao,
  diasAlerta,
  mapaUsuarios,
  aoFechar,
  aoEditar,
  aoMudar,
}: {
  solicitacao: SolicitacaoResumo | null;
  diasAlerta: number;
  mapaUsuarios: Record<string, string>;
  aoFechar: () => void;
  aoEditar: (s: SolicitacaoResumo) => void;
  aoMudar: () => void;
}) {
  const { pode } = useSessao();

  const { data: extras } = useQuery({
    queryKey: ["solicitacao-detalhe", solicitacao?.id],
    enabled: Boolean(solicitacao?.id),
    queryFn: async () => {
      const supabase = createClient();
      const [part, canc, hist] = await Promise.all([
        supabase
          .from("vw_participacoes")
          .select("*")
          .eq("solicitacao_id", solicitacao!.id)
          .order("pessoa_nome"),
        supabase
          .from("vw_cancelamentos_resumo")
          .select("*")
          .eq("solicitacao_id", solicitacao!.id)
          .order("data_cancelamento", { ascending: false }),
        supabase
          .from("solicitacao_historico")
          .select("*")
          .eq("solicitacao_id", solicitacao!.id)
          .order("created_at", { ascending: false }),
      ]);
      return {
        participantes: part.data ?? [],
        cancelamentos: canc.data ?? [],
        statusHistorico: hist.data ?? [],
      };
    },
  });

  const atrasada =
    solicitacao &&
    solicitacao.status === "pendente" &&
    diasEntre(solicitacao.data_registro, hojeISO()) > diasAlerta;

  return (
    <Sheet open={Boolean(solicitacao)} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-2xl">
        {solicitacao && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <SheetTitle className="tabular">
                  N° {String(solicitacao.numero ?? 0).padStart(2, "0")} · SEI {solicitacao.processo_sei}
                </SheetTitle>
                <StatusBadge status={solicitacao.status} />
                {atrasada && <SeloAtrasada dias={diasEntre(solicitacao.data_registro, hojeISO())} />}
              </div>
              <SheetDescription>
                {ROTULO_TIPO_REGISTRO[solicitacao.tipo]} · Registrada em {formatarData(solicitacao.data_registro)}
              </SheetDescription>
            </SheetHeader>

            <div className="flex flex-wrap gap-2 px-4">
              {pode("escrever") && (
                <Button size="sm" variant="outline" onClick={() => aoEditar(solicitacao)}>
                  <Pencil aria-hidden /> Editar
                </Button>
              )}
              {pode("escrever") && solicitacao.status !== "cancelada" && (
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/cancelamentos?novo=1&solicitacao=${solicitacao.id}`}>
                    <Ban aria-hidden /> Registrar cancelamento
                  </Link>
                </Button>
              )}
              <Button size="sm" variant="outline" asChild>
                <Link href={`/processos?sei=${solicitacao.processo_sei}`}>Ver processo SEI</Link>
              </Button>
              {pode("excluir_logico") && (
                <Confirmar
                  titulo="Excluir solicitação"
                  descricao="A exclusão é lógica e fica registrada na auditoria."
                  pedirMotivo="Motivo da exclusão *"
                  textoConfirmar="Excluir"
                  aoConfirmar={async (motivo) => {
                    const r = await excluirSolicitacaoLogico(solicitacao.id, motivo);
                    if (!r.ok) {
                      toast.error(r.erro);
                      return;
                    }
                    toast.success("Solicitação excluída.");
                    aoFechar();
                    aoMudar();
                  }}
                  gatilho={
                    <Button size="sm" variant="destructive">
                      <Trash2 aria-hidden /> Excluir
                    </Button>
                  }
                />
              )}
            </div>

            <Tabs defaultValue="resumo" className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="resumo">Resumo</TabsTrigger>
                <TabsTrigger value="participantes">Participantes ({solicitacao.quantidade_pessoas})</TabsTrigger>
                <TabsTrigger value="cancelamentos">Cancelamentos ({extras?.cancelamentos.length ?? 0})</TabsTrigger>
                <TabsTrigger value="anexos">Anexos</TabsTrigger>
                <TabsTrigger value="historico">Histórico</TabsTrigger>
              </TabsList>

              <ScrollArea className="mt-3 flex-1 pr-2">
                <TabsContent value="resumo" className="space-y-4">
                  <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Descrição</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap">{solicitacao.descricao}</dd>
                    </div>
                    {solicitacao.evento_id && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Evento</dt>
                        <dd>
                          <Link href={`/eventos?ver=${solicitacao.evento_id}`} className="font-medium text-primary hover:underline">
                            {solicitacao.evento_nome}
                          </Link>
                          <span className="ml-2 text-xs text-muted-foreground">
                            {formatarPeriodo(solicitacao.evento_inicio, solicitacao.evento_fim)}
                            {solicitacao.evento_cidade
                              ? ` · ${solicitacao.evento_cidade}${solicitacao.evento_uf ? `/${solicitacao.evento_uf}` : ""}`
                              : ""}
                          </span>
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-xs text-muted-foreground">Pessoas</dt>
                      <dd className="tabular font-medium">
                        {solicitacao.quantidade_pessoas} registradas ({solicitacao.pessoas_ativas} ativas ·{" "}
                        {solicitacao.pessoas_canceladas} canceladas)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Responsável</dt>
                      <dd>{solicitacao.responsavel_id ? mapaUsuarios[solicitacao.responsavel_id] ?? "—" : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Data de entrega</dt>
                      <dd className="tabular">{formatarData(solicitacao.data_entrega)}</dd>
                    </div>
                    {solicitacao.origem_importacao && (
                      <div>
                        <dt className="text-xs text-muted-foreground">Origem da importação</dt>
                        <dd className="font-mono text-xs">{solicitacao.origem_importacao}</dd>
                      </div>
                    )}
                    {solicitacao.observacoes && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">Observações</dt>
                        <dd className="whitespace-pre-wrap">{solicitacao.observacoes}</dd>
                      </div>
                    )}
                  </dl>
                </TabsContent>

                <TabsContent value="participantes">
                  {!extras || extras.participantes.length === 0 ? (
                    <EstadoVazio titulo="Nenhum participante nominal vinculado" />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Participante</TableHead>
                          <TableHead>Tipo</TableHead>
                          <TableHead>Situação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {extras.participantes.map((p) => (
                          <TableRow key={p.participante_id}>
                            <TableCell>
                              <Link href={`/pessoas?ver=${p.pessoa_id}`} className="font-medium hover:underline">
                                {p.pessoa_nome}
                              </Link>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">{ROTULO_TIPO_PESSOA[p.pessoa_tipo]}</TableCell>
                            <TableCell>
                              <Badge variant={p.situacao === "cancelado" ? "destructive" : "secondary"}>
                                {p.situacao === "cancelado"
                                  ? `Cancelado em ${formatarData(p.cancelado_em)}`
                                  : "Ativo"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="cancelamentos">
                  {!extras || extras.cancelamentos.length === 0 ? (
                    <EstadoVazio titulo="Nenhum cancelamento registrado para esta solicitação" />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>Pessoas</TableHead>
                          <TableHead>Motivo</TableHead>
                          <TableHead>Situação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {extras.cancelamentos.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell className="tabular whitespace-nowrap">{formatarData(c.data_cancelamento)}</TableCell>
                            <TableCell>
                              <span className="tabular font-medium">{c.quantidade_pessoas}</span>
                              {c.nomes_cancelados && <p className="text-xs text-muted-foreground">{c.nomes_cancelados}</p>}
                            </TableCell>
                            <TableCell className="text-xs">
                              {c.motivo_nome ?? "—"}
                              {c.motivo_detalhe && <p className="text-muted-foreground">{c.motivo_detalhe}</p>}
                            </TableCell>
                            <TableCell>
                              <SeloSituacao ativo={!c.desfeito_em} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="anexos">
                  <PainelAnexos entidade="solicitacao" entidadeId={solicitacao.id} />
                </TabsContent>

                <TabsContent value="historico" className="space-y-4">
                  {extras && extras.statusHistorico.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">Mudanças de status</p>
                      <ul className="divide-y rounded-lg border text-sm">
                        {extras.statusHistorico.map((h) => (
                          <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <div className="flex items-center gap-2">
                              {h.status_anterior && (
                                <>
                                  <span className="text-xs text-muted-foreground">{ROTULO_STATUS[h.status_anterior]}</span>
                                  <span className="text-xs text-muted-foreground">→</span>
                                </>
                              )}
                              <StatusBadge status={h.status_novo} />
                              {h.usuario_id && (
                                <span className="text-xs text-muted-foreground">por {mapaUsuarios[h.usuario_id] ?? "Usuário"}</span>
                              )}
                            </div>
                            <span className="tabular text-xs text-muted-foreground">{formatarDataHora(h.created_at)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Auditoria detalhada</p>
                    <AbaHistorico tabela="solicitacoes" registroId={solicitacao.id} />
                  </div>
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
