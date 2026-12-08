"use client";
import { AlertCircle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SeletorEvento, type EventoOpcao } from "@/components/comum/seletor-evento";
import { useSessao } from "@/components/layout/sessao-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { gerarDescricaoPadrao } from "@/features/importacao/eventos";
import { hojeISO, periodoPorExtenso } from "@/lib/datas";
import { separarPessoas } from "@/lib/nomes";
import { normalizarSei } from "@/lib/sei";
import type { TipoRegistro } from "@/lib/supabase/database.types";
import { pluralizar } from "@/lib/texto";
import { criarSolicitacoesEmLote } from "./actions";

type LinhaLote = { uid: string; sei: string; pessoas: string };

let seqUid = 0;
const novaLinha = (sei = "", pessoas = ""): LinhaLote => ({ uid: `L${++seqUid}`, sei, pessoas });

function validarLinha(l: LinhaLote) {
  const sei = normalizarSei(l.sei);
  const { nomes } = separarPessoas(l.pessoas);
  const erros: string[] = [];
  if (!sei) erros.push("SEI inválido");
  if (nomes.length === 0) erros.push("Informe o(s) nome(s)");
  return { valida: erros.length === 0, sei, nomes, erros };
}

export function ModalLoteSolicitacoes({
  aberto,
  tipoPadrao,
  aoFechar,
  aoConcluir,
}: {
  aberto: boolean;
  tipoPadrao: TipoRegistro;
  aoFechar: () => void;
  aoConcluir: () => void;
}) {
  const sessao = useSessao();
  const [evento, setEvento] = useState<EventoOpcao | null>(null);
  const [dataRegistro, setDataRegistro] = useState(hojeISO());
  const [status, setStatus] = useState<"pendente" | "em_andamento" | "entregue">("pendente");
  const [descricao, setDescricao] = useState("");
  const [linhas, setLinhas] = useState<LinhaLote[]>([novaLinha(), novaLinha(), novaLinha()]);
  const [salvando, setSalvando] = useState(false);

  const aoColarTabela = (e: React.ClipboardEvent, indice: number) => {
    const texto = e.clipboardData.getData("text/plain");
    if (!texto.includes("\n") && !texto.includes("\t")) return;
    e.preventDefault();
    const novas = texto
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const partes = l.split("\t");
        if (partes.length >= 2) return novaLinha(partes[0].trim(), partes.slice(1).join(", ").trim());
        const m = l.match(/^(\d{2}\.?\d{6}-?\d)\s+(.+)$/);
        if (m) return novaLinha(m[1], m[2]);
        return novaLinha(l, "");
      });
    if (novas.length === 0) return;
    setLinhas((prev) => {
      const antes = prev.slice(0, indice).filter((x) => x.sei.trim() || x.pessoas.trim());
      const depois = prev.slice(indice + 1).filter((x) => x.sei.trim() || x.pessoas.trim());
      return [...antes, ...novas, ...depois];
    });
  };

  const preenchidas = linhas.filter((l) => l.sei.trim() || l.pessoas.trim());
  const avaliadas = preenchidas.map((l) => ({ linha: l, ...validarLinha(l) }));
  const validas = avaliadas.filter((a) => a.valida);
  const invalidas = avaliadas.filter((a) => !a.valida);
  const totalPessoas = validas.reduce((s, a) => s + a.nomes.length, 0);

  const enviar = async () => {
    if (!evento || validas.length === 0 || invalidas.length > 0) return;
    setSalvando(true);
    const r = await criarSolicitacoesEmLote({
      evento_id: evento.id,
      data_registro: dataRegistro,
      tipo: tipoPadrao,
      status,
      responsavel_id: sessao.id,
      descricao,
      linhas: validas.map((v) => ({ sei: v.sei!, pessoas: v.linha.pessoas })),
    });
    setSalvando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(
      `${pluralizar(r.dados.criadas, "solicitação criada", "solicitações criadas")} (${pluralizar(r.dados.pessoasTotal, "pessoa", "pessoas")}).`,
    );
    if (r.dados.conflitos > 0) {
      toast.warning(`${pluralizar(r.dados.conflitos, "conflito de agenda", "conflitos de agenda")} detectado(s).`);
    }
    setLinhas([novaLinha(), novaLinha(), novaLinha()]);
    aoConcluir();
    aoFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Lançar várias solicitações de uma vez</DialogTitle>
          <DialogDescription>
            Ideal para grandes eventos (ex.: ENTC). Escolha o evento uma vez e preencha ou cole do Excel duas colunas: SEI e Solicitante(s).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Evento *</Label>
              <SeletorEvento
                valor={evento}
                aoMudar={(ev) => {
                  setEvento(ev);
                  if (ev) {
                    setDescricao(
                      gerarDescricaoPadrao({
                        nome: ev.nome,
                        data_inicio: ev.data_inicio,
                        data_fim: ev.data_fim,
                        cidade: ev.cidade,
                        uf: ev.uf,
                        pais: ev.pais,
                        periodoExtenso: periodoPorExtenso(ev.data_inicio, ev.data_fim),
                      }),
                    );
                  }
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lote-data">Data de registro *</Label>
              <Input id="lote-data" type="date" value={dataRegistro} onChange={(e) => setDataRegistro(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="lote-desc">Descrição padrão *</Label>
              <Textarea id="lote-desc" rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lote-status">Status inicial</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                <SelectTrigger id="lote-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="em_andamento">Em andamento</SelectItem>
                  <SelectItem value="entregue">Entregue</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Linhas (cole diretamente do Excel em qualquer célula)</Label>
              <Button type="button" variant="outline" size="xs" onClick={() => setLinhas((p) => [...p, novaLinha()])}>
                <Plus aria-hidden /> Adicionar linha
              </Button>
            </div>
            <ScrollArea className="max-h-64 rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs">
                    <th className="w-8 px-2 py-1.5 text-center">#</th>
                    <th className="w-40 px-2 py-1.5">Processo SEI</th>
                    <th className="px-2 py-1.5">Solicitante(s) (separe vários por vírgula)</th>
                    <th className="w-28 px-2 py-1.5">Validação</th>
                    <th className="w-8 px-1" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {linhas.map((l, idx) => {
                    const vazia = !l.sei.trim() && !l.pessoas.trim();
                    const av = vazia ? null : validarLinha(l);
                    return (
                      <tr key={l.uid} className={av && !av.valida ? "bg-status-cancelada-bg/35" : ""}>
                        <td className="tabular px-2 py-1 text-center text-xs text-muted-foreground">{idx + 1}</td>
                        <td className="p-1">
                          <Input
                            className="h-8 font-mono text-xs"
                            placeholder="26.000107-4"
                            value={l.sei}
                            onPaste={(e) => aoColarTabela(e, idx)}
                            onChange={(e) =>
                              setLinhas((p) => p.map((x) => (x.uid === l.uid ? { ...x, sei: e.target.value } : x)))
                            }
                          />
                        </td>
                        <td className="p-1">
                          <Input
                            className="h-8 text-xs"
                            placeholder="Nome completo"
                            value={l.pessoas}
                            onPaste={(e) => aoColarTabela(e, idx)}
                            onChange={(e) =>
                              setLinhas((p) => p.map((x) => (x.uid === l.uid ? { ...x, pessoas: e.target.value } : x)))
                            }
                          />
                        </td>
                        <td className="px-2 py-1 text-xs">
                          {av &&
                            (av.valida ? (
                              <span className="inline-flex items-center gap-1 text-status-entregue">
                                <CheckCircle2 className="size-3.5" aria-hidden /> {av.nomes.length}p
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-destructive" title={av.erros.join("; ")}>
                                <AlertCircle className="size-3.5" aria-hidden /> {av.erros[0]}
                              </span>
                            ))}
                        </td>
                        <td className="p-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Remover linha"
                            onClick={() => setLinhas((p) => (p.length > 1 ? p.filter((x) => x.uid !== l.uid) : [novaLinha()]))}
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter className="sm:items-center sm:justify-between">
          <p className="tabular text-xs text-muted-foreground">
            Prévia: <strong>{pluralizar(validas.length, "solicitação válida", "solicitações válidas")}</strong> ·{" "}
            {pluralizar(totalPessoas, "pessoa", "pessoas")}
            {invalidas.length > 0 && (
              <span className="ml-2 text-destructive">({pluralizar(invalidas.length, "linha inválida", "linhas inválidas")})</span>
            )}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button
              disabled={salvando || !evento || descricao.trim().length < 3 || validas.length === 0 || invalidas.length > 0}
              onClick={enviar}
            >
              {salvando ? "Criando…" : `Criar ${validas.length} solicitação(ões)`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
