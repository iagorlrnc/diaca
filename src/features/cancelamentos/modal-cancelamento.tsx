"use client";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/comum/status";
import { useSessao } from "@/components/layout/sessao-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PainelAnexos } from "@/features/anexos/painel-anexos";
import { formatarData, formatarPeriodo, hojeISO } from "@/lib/datas";
import { createClient } from "@/lib/supabase/client";
import type { SolicitacaoResumo } from "@/lib/supabase/database.types";
import { pluralizar, termoBusca } from "@/lib/texto";
import { desfazerCancelamento, registrarCancelamento } from "./actions";

type Motivo = { id: number; nome: string };

export function ModalCancelamento({
  aberto,
  solicitacaoInicial,
  motivos,
  aoFechar,
  aoConcluir,
}: {
  aberto: boolean;
  solicitacaoInicial: SolicitacaoResumo | null;
  motivos: Motivo[];
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const { pode } = useSessao();
  const [etapa, setEtapa] = useState<1 | 2 | 3>(solicitacaoInicial ? 2 : 1);
  const [busca, setBusca] = useState("");
  const [solicitacao, setSolicitacao] = useState<SolicitacaoResumo | null>(solicitacaoInicial);
  const [selecionados, setSelecionados] = useState<string[] | null>(null);
  const [quantidadeManual, setQuantidadeManual] = useState(1);
  const [dataCanc, setDataCanc] = useState(hojeISO());
  const [motivoId, setMotivoId] = useState<string>(motivos[0] ? String(motivos[0].id) : "");
  const [detalhe, setDetalhe] = useState("");
  const [solicitadoPor, setSolicitadoPor] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [confirmarDup, setConfirmarDup] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [criadoId, setCriadoId] = useState<string | null>(null);

  const { data: encontradas = [], isFetching: buscando } = useQuery({
    queryKey: ["buscar-sol-cancelamento", busca],
    enabled: aberto && etapa === 1,
    queryFn: async () => {
      const supabase = createClient();
      let q = supabase
        .from("vw_solicitacoes_resumo")
        .select("*")
        .neq("status", "cancelada")
        .order("data_registro", { ascending: false })
        .limit(20);
      if (busca.trim()) q = q.ilike("busca", `%${termoBusca(busca.trim())}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: infoSol } = useQuery({
    queryKey: ["sol-cancelamento-part", solicitacao?.id],
    enabled: aberto && Boolean(solicitacao?.id),
    queryFn: async () => {
      const supabase = createClient();
      const [partRes, dupRes] = await Promise.all([
        supabase
          .from("vw_participacoes")
          .select("*")
          .eq("solicitacao_id", solicitacao!.id)
          .order("pessoa_nome"),
        supabase
          .from("cancelamentos")
          .select("id, data_cancelamento, quantidade_pessoas")
          .eq("processo_sei", solicitacao!.processo_sei)
          .is("deleted_at", null)
          .is("desfeito_em", null),
      ]);
      return {
        participantes: partRes.data ?? [],
        cancelamentosAtivos: dupRes.data ?? [],
      };
    },
  });

  const ativos = (infoSol?.participantes ?? []).filter((p) => p.situacao === "ativo");
  const idsMarcados = selecionados ?? ativos.map((p) => p.participante_id);
  const jaTemCancelamento = (infoSol?.cancelamentosAtivos.length ?? 0) > 0;
  const motivoObj = motivos.find((m) => String(m.id) === motivoId);
  const exigeDetalhe = motivoObj?.nome.toLowerCase() === "outro";

  const qtdCancelar = ativos.length > 0 ? idsMarcados.length : quantidadeManual;
  const dataValida = !solicitacao || dataCanc >= solicitacao.data_registro;

  const concluir = async () => {
    if (!solicitacao) return;
    setEnviando(true);
    const r = await registrarCancelamento({
      solicitacao_id: solicitacao.id,
      data_cancelamento: dataCanc,
      participante_ids: ativos.length > 0 ? idsMarcados : null,
      quantidade: ativos.length > 0 ? idsMarcados.length : quantidadeManual,
      motivo_id: Number(motivoId),
      motivo_detalhe: detalhe || null,
      solicitado_por: solicitadoPor || null,
      observacoes: observacoes || null,
      confirmar_duplicado: confirmarDup,
    });
    setEnviando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    const idNovo = r.dados;
    setCriadoId(idNovo);
    aoConcluir();

    toast.success(`Cancelamento registrado (${pluralizar(qtdCancelar, "pessoa", "pessoas")}).`, {
      duration: 10000,
      action: pode("desfazer_cancelamento")
        ? {
            label: "Desfazer",
            onClick: async () => {
              const u = await desfazerCancelamento(idNovo);
              if (!u.ok) toast.error(u.erro);
              else {
                toast.success("Cancelamento desfeito.");
                aoConcluir();
              }
            },
          }
        : undefined,
    });
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{criadoId ? "Cancelamento registrado" : "Registrar cancelamento"}</DialogTitle>
          <DialogDescription>
            {criadoId
              ? "Se desejar, anexe o ofício ou e-mail do cancelamento abaixo."
              : `Etapa ${etapa} de 3 — ${
                  etapa === 1 ? "Localizar solicitação" : etapa === 2 ? "Participantes e dados" : "Confirmar resumo"
                }`}
          </DialogDescription>
        </DialogHeader>

        {criadoId ? (
          <div className="space-y-4">
            <PainelAnexos entidade="cancelamento" entidadeId={criadoId} />
            <DialogFooter>
              <Button onClick={aoFechar}>Concluir</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            {etapa === 1 && (
              <div className="space-y-3">
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden />
                  <Input
                    className="pl-8"
                    placeholder="Buscar por SEI, pessoa ou evento…"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    autoFocus
                  />
                </div>
                <ScrollArea className="h-72 rounded-md border">
                  {buscando ? (
                    <p className="p-4 text-sm text-muted-foreground">Buscando solicitações…</p>
                  ) : encontradas.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">Nenhuma solicitação ativa encontrada.</p>
                  ) : (
                    <ul className="divide-y">
                      {encontradas.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSolicitacao(s);
                              setSelecionados(null);
                              setQuantidadeManual(Math.max(s.quantidade_pessoas, 1));
                              setConfirmarDup(false);
                              setEtapa(2);
                            }}
                            className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted/60"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="tabular font-mono text-xs font-semibold">{s.processo_sei}</span>
                                <span className="text-xs text-muted-foreground">{formatarData(s.data_registro)}</span>
                                <StatusBadge status={s.status} />
                              </div>
                              <p className="mt-0.5 truncate font-medium">{s.evento_nome ?? s.descricao}</p>
                              {s.nomes && <p className="truncate text-xs text-muted-foreground">{s.nomes}</p>}
                            </div>
                            <span className="tabular shrink-0 text-xs font-medium text-muted-foreground">
                              {pluralizar(s.pessoas_ativas || s.quantidade_pessoas, "pessoa", "pessoas")}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </ScrollArea>
              </div>
            )}

            {etapa === 2 && solicitacao && (
              <ScrollArea className="max-h-[60vh] pr-2">
                <div className="space-y-4">
                  <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular font-mono font-semibold">SEI {solicitacao.processo_sei}</span>
                      <span className="text-xs text-muted-foreground">
                        Registrada em {formatarData(solicitacao.data_registro)}
                      </span>
                    </div>
                    <p className="mt-1 font-medium">{solicitacao.evento_nome ?? solicitacao.descricao}</p>
                    {solicitacao.evento_inicio && (
                      <p className="text-xs text-muted-foreground">
                        {formatarPeriodo(solicitacao.evento_inicio, solicitacao.evento_fim)}
                      </p>
                    )}
                  </div>

                  {jaTemCancelamento && (
                    <div className="space-y-2 rounded-lg border border-status-pendente/50 bg-status-pendente-bg/40 p-3 text-xs text-status-pendente">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                        <div>
                          <p className="font-semibold">Atenção: cancelamento já existente para este SEI</p>
                          <p>
                            Este processo já tem {infoSol?.cancelamentosAtivos.length} cancelamento(s) ativo(s). Confirme que
                            este é um novo cancelamento (por exemplo, de outro participante) e não uma duplicidade.
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 font-medium">
                        <Checkbox checked={confirmarDup} onCheckedChange={(v) => setConfirmarDup(Boolean(v))} />
                        Confirmo que não se trata de cancelamento duplicado
                      </label>
                    </div>
                  )}

                  {ativos.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Participantes a cancelar *</Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            setSelecionados(
                              idsMarcados.length === ativos.length ? [] : ativos.map((p) => p.participante_id),
                            )
                          }
                        >
                          {idsMarcados.length === ativos.length ? "Desmarcar todos" : "Selecionar todos"}
                        </Button>
                      </div>
                      <div className="divide-y rounded-md border">
                        {ativos.map((p) => {
                          const marcado = idsMarcados.includes(p.participante_id);
                          return (
                            <label
                              key={p.participante_id}
                              className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-muted/40"
                            >
                              <Checkbox
                                checked={marcado}
                                onCheckedChange={(v) => {
                                  const atual = selecionados ?? ativos.map((x) => x.participante_id);
                                  setSelecionados(
                                    v ? [...atual, p.participante_id] : atual.filter((x) => x !== p.participante_id),
                                  );
                                }}
                              />
                              <span>{p.pessoa_nome}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="c-qtd">Quantidade de pessoas canceladas *</Label>
                      <Input
                        id="c-qtd"
                        type="number"
                        min={1}
                        value={quantidadeManual}
                        onChange={(e) => setQuantidadeManual(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="c-data">Data do cancelamento *</Label>
                      <Input
                        id="c-data"
                        type="date"
                        min={solicitacao.data_registro}
                        value={dataCanc}
                        onChange={(e) => setDataCanc(e.target.value)}
                      />
                      {!dataValida && (
                        <p className="text-xs text-destructive">
                          Não pode ser anterior a {formatarData(solicitacao.data_registro)}.
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="c-motivo">Motivo *</Label>
                      <Select value={motivoId} onValueChange={setMotivoId}>
                        <SelectTrigger id="c-motivo">
                          <SelectValue placeholder="Escolha o motivo…" />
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
                      <Label htmlFor="c-detalhe">Detalhe do motivo *</Label>
                      <Input
                        id="c-detalhe"
                        value={detalhe}
                        onChange={(e) => setDetalhe(e.target.value)}
                        placeholder="Descreva o motivo…"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="c-por">Solicitado por</Label>
                    <Input
                      id="c-por"
                      value={solicitadoPor}
                      onChange={(e) => setSolicitadoPor(e.target.value)}
                      placeholder="Nome, gabinete ou ofício"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="c-obs">Observações</Label>
                    <Textarea id="c-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
                  </div>
                </div>
              </ScrollArea>
            )}

            {etapa === 3 && solicitacao && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4 text-sm">
                <p className="font-semibold">
                  Cancelar {qtdCancelar} de {Math.max(ativos.length, solicitacao.quantidade_pessoas)} participante(s) da
                  solicitação SEI {solicitacao.processo_sei}?
                </p>
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Evento / Registro</dt>
                    <dd className="font-medium">{solicitacao.evento_nome ?? solicitacao.descricao}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Data do cancelamento</dt>
                    <dd className="tabular font-medium">{formatarData(dataCanc)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Motivo</dt>
                    <dd className="font-medium">
                      {motivoObj?.nome}
                      {detalhe ? ` — ${detalhe}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Solicitado por</dt>
                    <dd className="font-medium">{solicitadoPor || "—"}</dd>
                  </div>
                </dl>
                {ativos.length > 0 && (
                  <div className="text-xs">
                    <p className="text-muted-foreground">Participantes selecionados:</p>
                    <p className="mt-0.5 font-medium">
                      {ativos
                        .filter((p) => idsMarcados.includes(p.participante_id))
                        .map((p) => p.pessoa_nome)
                        .join(", ")}
                    </p>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="sm:justify-between">
              <div>
                {etapa > 1 && !(etapa === 2 && solicitacaoInicial) && (
                  <Button type="button" variant="outline" onClick={() => setEtapa((e) => (e === 3 ? 2 : 1))}>
                    <ChevronLeft aria-hidden /> Voltar
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={aoFechar}>
                  Fechar
                </Button>
                {etapa === 2 && (
                  <Button
                    type="button"
                    disabled={
                      !dataValida ||
                      !motivoId ||
                      qtdCancelar < 1 ||
                      (exigeDetalhe && detalhe.trim().length < 3) ||
                      (jaTemCancelamento && !confirmarDup)
                    }
                    onClick={() => setEtapa(3)}
                  >
                    Revisar resumo <ChevronRight aria-hidden />
                  </Button>
                )}
                {etapa === 3 && (
                  <Button type="button" variant="destructive" disabled={enviando} onClick={concluir}>
                    <Check aria-hidden /> {enviando ? "Registrando…" : "Confirmar cancelamento"}
                  </Button>
                )}
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
