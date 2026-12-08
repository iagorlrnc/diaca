"use client";
import { AlertTriangle, Ban, ClipboardList, Download, HandHelping, History, Paperclip, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { InputSei } from "@/components/comum/input-sei";
import { SeloSituacao, StatusBadge } from "@/components/comum/status";
import { EstadoVazio } from "@/components/comum/vazio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obterUrlAnexo } from "@/features/anexos/actions";
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarData, formatarDataHora, formatarPeriodo } from "@/lib/datas";
import { ROTULO_CANAL, ROTULO_PUBLICO, ROTULO_STATUS, ROTULO_TIPO_REGISTRO } from "@/lib/rotulos";
import type {
  Anexo,
  Atendimento,
  CancelamentoResumo,
  SolicitacaoHistorico,
  SolicitacaoResumo,
} from "@/lib/supabase/database.types";

type Recente = {
  id: string;
  processo_sei: string;
  data_registro: string;
  tipo: SolicitacaoResumo["tipo"];
  descricao: string;
  evento_nome: string | null;
  status: SolicitacaoResumo["status"];
  quantidade_pessoas: number;
};

type Duplicado = {
  processo_sei: string;
  quantidade: number;
  primeira_data: string;
  ultima_data: string;
};

type DetalheSei = {
  solicitacoes: SolicitacaoResumo[];
  cancelamentos: CancelamentoResumo[];
  historico: SolicitacaoHistorico[];
  anexos: Anexo[];
  atendimentos: Atendimento[];
  usuarios: { id: string; nome: string }[];
};

export function ProcessosView({
  sei,
  recentes,
  duplicados,
  detalhe,
}: {
  sei: string;
  recentes: Recente[];
  duplicados: Duplicado[];
  detalhe: DetalheSei | null;
}) {
  const { definir } = useParametrosUrl();
  const [entrada, setEntrada] = useState(sei);

  const mapaUsuarios = useMemo(
    () => Object.fromEntries((detalhe?.usuarios ?? []).map((u) => [u.id, u.nome])),
    [detalhe],
  );

  // Linha do tempo cronológica unificada
  const linhaTempo = useMemo(() => {
    if (!detalhe) return [];
    const eventos: { id: string; quando: string; tipo: "solicitacao" | "cancelamento" | "atendimento" | "historico"; titulo: string; corpo: React.ReactNode }[] = [];

    for (const s of detalhe.solicitacoes) {
      eventos.push({
        id: `s-${s.id}`,
        quando: s.created_at,
        tipo: "solicitacao",
        titulo: `${ROTULO_TIPO_REGISTRO[s.tipo]} · N° ${String(s.numero ?? 0).padStart(2, "0")}`,
        corpo: (
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular font-medium">Data: {formatarData(s.data_registro)}</span>
              <StatusBadge status={s.status} />
              <Badge variant="outline" className="tabular">
                {s.quantidade_pessoas} pessoa(s)
              </Badge>
            </div>
            <p className="text-sm text-foreground">{s.descricao}</p>
            {s.evento_id && (
              <p>
                Evento:{" "}
                <Link href={`/eventos?ver=${s.evento_id}`} className="font-medium text-primary hover:underline">
                  {s.evento_nome}
                </Link>{" "}
                ({formatarPeriodo(s.evento_inicio, s.evento_fim)})
              </p>
            )}
            {s.nomes && <p className="text-muted-foreground">Solicitante(s): {s.nomes}</p>}
            {s.observacoes && <p className="text-muted-foreground">Obs.: {s.observacoes}</p>}
            <div className="pt-1">
              <Link href={`/solicitacoes?ver=${s.id}`} className="font-medium text-primary hover:underline">
                Abrir solicitação →
              </Link>
            </div>
          </div>
        ),
      });
    }

    for (const c of detalhe.cancelamentos) {
      eventos.push({
        id: `c-${c.id}`,
        quando: c.created_at,
        tipo: "cancelamento",
        titulo: `Cancelamento (${c.quantidade_pessoas} pessoa${c.quantidade_pessoas > 1 ? "s" : ""})`,
        corpo: (
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular font-medium">Data: {formatarData(c.data_cancelamento)}</span>
              <SeloSituacao ativo={!c.desfeito_em} />
            </div>
            {c.nomes_cancelados && <p>Cancelados: {c.nomes_cancelados}</p>}
            <p className="text-muted-foreground">
              Motivo: {c.motivo_nome ?? "—"}
              {c.motivo_detalhe ? ` — ${c.motivo_detalhe}` : ""}
            </p>
            {c.solicitado_por && <p className="text-muted-foreground">Solicitado por: {c.solicitado_por}</p>}
          </div>
        ),
      });
    }

    for (const a of detalhe.atendimentos) {
      eventos.push({
        id: `a-${a.id}`,
        quando: a.created_at,
        tipo: "atendimento",
        titulo: `Atendimento ${ROTULO_PUBLICO[a.publico]} (${a.quantidade})`,
        corpo: (
          <p className="text-xs text-muted-foreground">
            {formatarData(a.data)} · Canal: {ROTULO_CANAL[a.canal]}
            {a.assunto ? ` · ${a.assunto}` : ""}
          </p>
        ),
      });
    }

    for (const h of detalhe.historico) {
      eventos.push({
        id: `h-${h.id}`,
        quando: h.created_at,
        tipo: "historico",
        titulo: h.status_anterior
          ? `Status: ${ROTULO_STATUS[h.status_anterior]} → ${ROTULO_STATUS[h.status_novo]}`
          : `Status inicial: ${ROTULO_STATUS[h.status_novo]}`,
        corpo: (
          <p className="text-xs text-muted-foreground">
            {h.usuario_id ? `Por ${mapaUsuarios[h.usuario_id] ?? "Usuário"}` : "Sistema"}
            {h.comentario ? ` · ${h.comentario}` : ""}
          </p>
        ),
      });
    }

    return eventos.sort((a, b) => b.quando.localeCompare(a.quando));
  }, [detalhe, mapaUsuarios]);

  const baixar = async (id: string) => {
    const r = await obterUrlAnexo(id);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    window.open(r.dados.url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-5">
      <CabecalhoPagina
        titulo="Processos SEI"
        descricao="Consulte a linha do tempo completa de um processo SEI: solicitações, cancelamentos, anexos e histórico."
      />

      <form
        className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          definir({ sei: entrada.trim() || null });
        }}
      >
        <div className="w-60">
          <InputSei value={entrada} onChange={setEntrada} placeholder="26.000107-4" aria-label="Número do processo SEI" />
        </div>
        <Button type="submit" size="sm">
          <Search aria-hidden /> Consultar processo
        </Button>
        {sei && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setEntrada("");
              definir({ sei: null });
            }}
          >
            Limpar
          </Button>
        )}
      </form>

      {sei && detalhe ? (
        detalhe.solicitacoes.length === 0 && detalhe.cancelamentos.length === 0 ? (
          <EstadoVazio
            titulo={`Nenhum registro encontrado para o SEI ${sei}`}
            descricao="Verifique o número informado ou consulte os processos recentes abaixo."
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-4">
              <div>
                <p className="text-xs text-muted-foreground">Processo SEI</p>
                <h2 className="tabular font-mono text-xl font-bold">{sei}</h2>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="secondary" className="tabular">
                  {detalhe.solicitacoes.length} solicitação(ões)
                </Badge>
                <Badge variant="secondary" className="tabular">
                  {detalhe.cancelamentos.length} cancelamento(s)
                </Badge>
                <Badge variant="secondary" className="tabular">
                  {detalhe.anexos.length} anexo(s)
                </Badge>
              </div>
            </div>

            {detalhe.solicitacoes.filter((s) => s.tipo === "informacao_academica" && s.quantidade_pessoas > 0).length > 1 && (
              <div className="flex items-center gap-2 rounded-lg border border-status-pendente/40 bg-status-pendente-bg/35 p-3 text-sm text-status-pendente">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                <span>Este processo SEI possui mais de uma solicitação de Informação Acadêmica registrada.</span>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-3 lg:col-span-2">
                <h3 className="text-sm font-semibold">Linha do tempo ({linhaTempo.length})</h3>
                <ol className="space-y-3">
                  {linhaTempo.map((ev) => {
                    const Icone =
                      ev.tipo === "solicitacao"
                        ? ClipboardList
                        : ev.tipo === "cancelamento"
                          ? Ban
                          : ev.tipo === "atendimento"
                            ? HandHelping
                            : History;
                    return (
                      <li key={ev.id} className="rounded-lg border bg-card p-3.5">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                            <Icone className="size-4 text-primary" aria-hidden />
                            {ev.titulo}
                          </span>
                          <span className="tabular text-xs text-muted-foreground">{formatarDataHora(ev.quando)}</span>
                        </div>
                        {ev.corpo}
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Anexos do processo ({detalhe.anexos.length})</h3>
                {detalhe.anexos.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
                    <Paperclip className="size-4" aria-hidden /> Nenhum arquivo anexado a este SEI.
                  </div>
                ) : (
                  <ul className="divide-y rounded-lg border bg-card">
                    {detalhe.anexos.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{a.nome_arquivo}</p>
                          <p className="text-muted-foreground">{formatarDataHora(a.created_at)}</p>
                        </div>
                        <Button size="icon-xs" variant="ghost" onClick={() => void baixar(a.id)} aria-label={`Baixar ${a.nome_arquivo}`}>
                          <Download />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Processos recentes</CardTitle>
              <CardDescription>Clique em qualquer SEI para abrir a linha do tempo</CardDescription>
            </CardHeader>
            <CardContent>
              {recentes.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum processo cadastrado ainda.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {recentes.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEntrada(r.processo_sei);
                            definir({ sei: r.processo_sei });
                          }}
                          className="tabular font-mono text-xs font-semibold text-primary hover:underline"
                        >
                          {r.processo_sei}
                        </button>
                        <p className="truncate text-xs text-muted-foreground">{r.evento_nome ?? r.descricao}</p>
                      </div>
                      <StatusBadge status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Processos SEI com mais de uma solicitação</CardTitle>
              <CardDescription>Útil para revisar possíveis duplicidades</CardDescription>
            </CardHeader>
            <CardContent>
              {duplicados.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma duplicidade de SEI detectada.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {duplicados.map((d) => (
                    <li key={d.processo_sei} className="flex items-center justify-between gap-2 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEntrada(d.processo_sei);
                          definir({ sei: d.processo_sei });
                        }}
                        className="tabular font-mono text-xs font-semibold text-primary hover:underline"
                      >
                        {d.processo_sei}
                      </button>
                      <span className="tabular text-xs text-muted-foreground">
                        {d.quantidade} registros ({formatarData(d.primeira_data)} – {formatarData(d.ultima_data)})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
