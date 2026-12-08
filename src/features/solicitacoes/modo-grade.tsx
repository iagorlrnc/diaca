"use client";
import { AlertCircle, Check, Loader2, Plus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hojeISO } from "@/lib/datas";
import { separarPessoas } from "@/lib/nomes";
import { ROTULO_STATUS } from "@/lib/rotulos";
import { normalizarSei } from "@/lib/sei";
import type { SolicitacaoResumo, StatusSolicitacao, TipoRegistro } from "@/lib/supabase/database.types";
import { salvarLinhaGrade } from "./actions";

type EstadoLinha = "salvo" | "editado" | "salvando" | "erro";

type LinhaGrade = {
  uid: string;
  id?: string;
  numero: number | null;
  data_registro: string;
  processo_sei: string;
  nomes: string;
  descricao: string;
  status: StatusSolicitacao;
  observacoes: string;
  estado: EstadoLinha;
  erro?: string;
};

type Snapshot = {
  uid: string;
  campo: keyof Pick<LinhaGrade, "data_registro" | "processo_sei" | "nomes" | "descricao" | "status" | "observacoes">;
  antes: string;
};

let seqGrade = 0;

function paraLinha(s: SolicitacaoResumo): LinhaGrade {
  return {
    uid: s.id,
    id: s.id,
    numero: s.numero,
    data_registro: s.data_registro,
    processo_sei: s.processo_sei,
    nomes: s.nomes ?? "",
    descricao: s.descricao,
    status: s.status,
    observacoes: s.observacoes ?? "",
    estado: "salvo",
  };
}

function novaLinhaGrade(): LinhaGrade {
  return {
    uid: `nova-${++seqGrade}`,
    numero: null,
    data_registro: hojeISO(),
    processo_sei: "",
    nomes: "",
    descricao: "",
    status: "pendente",
    observacoes: "",
    estado: "editado",
  };
}

function validarLocal(l: LinhaGrade, tipo: TipoRegistro): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(l.data_registro)) return "Data inválida (aaaa-mm-dd).";
  if (!normalizarSei(l.processo_sei)) return "SEI inválido (formato 00.000000-0).";
  if (tipo === "informacao_academica" && separarPessoas(l.nomes).nomes.length === 0) {
    return "Informe ao menos um solicitante.";
  }
  if (l.descricao.trim().length < 3) return "Descrição obrigatória (mín. 3 caracteres).";
  return null;
}

function normalizarDataColada(valor: string): string {
  const limpo = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return limpo;
  const br = limpo.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (br) {
    const d = br[1].padStart(2, "0");
    const m = br[2].padStart(2, "0");
    const a = br[3] ? (br[3].length === 2 ? `20${br[3]}` : br[3]) : hojeISO().slice(0, 4);
    return `${a}-${m}-${d}`;
  }
  return hojeISO();
}

function normalizarStatusColado(valor?: string): "pendente" | "em_andamento" | "entregue" {
  const s = (valor ?? "").trim().toLowerCase();
  if (s.startsWith("entreg")) return "entregue";
  if (s.includes("andamento")) return "em_andamento";
  return "pendente";
}

/**
 * Modo grade editável (seção 7.1):
 * - Navegação por Tab, Enter e setas
 * - Ctrl+V cola várias linhas do Excel (salva automaticamente as válidas e destaca as inválidas)
 * - Cada linha salva sozinha com retorno visual
 * - Ctrl+Z desfaz a última edição
 */
export function ModoGradeSolicitacoes({
  iniciais,
  tipoPadrao,
  aoAtualizar,
}: {
  iniciais: SolicitacaoResumo[];
  tipoPadrao: TipoRegistro;
  aoAtualizar: () => void;
}) {
  const [linhas, setLinhas] = useState<LinhaGrade[]>(() => [...iniciais.map(paraLinha), novaLinhaGrade()]);
  const [pilhaUndo, setPilhaUndo] = useState<Snapshot[]>([]);
  const linhasRef = useRef(linhas);
  useEffect(() => {
    linhasRef.current = linhas;
  });

  const salvarLinha = useCallback(
    async (linha: LinhaGrade) => {
      // Linha completamente vazia nova: ignora
      if (!linha.id && !linha.processo_sei.trim() && !linha.nomes.trim() && !linha.descricao.trim()) {
        return;
      }
      const erroLocal = validarLocal(linha, tipoPadrao);
      if (erroLocal) {
        setLinhas((prev) => prev.map((x) => (x.uid === linha.uid ? { ...x, estado: "erro", erro: erroLocal } : x)));
        return;
      }

      setLinhas((prev) => prev.map((x) => (x.uid === linha.uid ? { ...x, estado: "salvando", erro: undefined } : x)));
      const sei = normalizarSei(linha.processo_sei) ?? linha.processo_sei;
      const statusEnvio =
        linha.status === "cancelada" || linha.status === "parcialmente_cancelada" ? "pendente" : linha.status;

      const r = await salvarLinhaGrade({
        id: linha.id,
        data_registro: linha.data_registro,
        tipo: tipoPadrao,
        processo_sei: sei,
        nomes: linha.nomes,
        descricao: linha.descricao,
        status: statusEnvio,
        observacoes: linha.observacoes,
      });

      if (!r.ok) {
        setLinhas((prev) => prev.map((x) => (x.uid === linha.uid ? { ...x, estado: "erro", erro: r.erro } : x)));
        return;
      }

      const salvo = r.dados;
      setLinhas((prev) => {
        const atualizadas = prev.map((x) =>
          x.uid === linha.uid
            ? {
                ...x,
                id: salvo.id,
                numero: salvo.numero,
                processo_sei: salvo.processo_sei,
                nomes: salvo.nomes ?? x.nomes,
                status: salvo.status,
                estado: "salvo" as const,
                erro: undefined,
              }
            : x,
        );
        const temVaziaNoFim = atualizadas.some((x) => !x.id && !x.processo_sei.trim() && !x.descricao.trim());
        return temVaziaNoFim ? atualizadas : [...atualizadas, novaLinhaGrade()];
      });
      aoAtualizar();
    },
    [tipoPadrao, aoAtualizar],
  );

  const alterarCampo = (
    uid: string,
    campo: Snapshot["campo"],
    valor: string,
    salvarAgora = false,
  ) => {
    const atual = linhasRef.current.find((l) => l.uid === uid);
    if (!atual) return;
    const valorAntes = String(atual[campo]);
    if (valorAntes === valor) return;

    setPilhaUndo((p) => [...p.slice(-29), { uid, campo, antes: valorAntes }]);
    const atualizada: LinhaGrade = { ...atual, [campo]: valor, estado: "editado", erro: undefined };
    setLinhas((prev) => prev.map((x) => (x.uid === uid ? atualizada : x)));
    if (salvarAgora) void salvarLinha(atualizada);
  };

  const desfazer = useCallback(() => {
    setPilhaUndo((pilha) => {
      if (pilha.length === 0) return pilha;
      const ultimo = pilha[pilha.length - 1];
      const alvo = linhasRef.current.find((l) => l.uid === ultimo.uid);
      if (alvo) {
        const revertida: LinhaGrade = { ...alvo, [ultimo.campo]: ultimo.antes, estado: "editado" };
        setLinhas((prev) => prev.map((x) => (x.uid === ultimo.uid ? revertida : x)));
        if (revertida.id) void salvarLinha(revertida);
      }
      return pilha.slice(0, -1);
    });
  }, [salvarLinha]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const el = e.target as HTMLElement | null;
        if (el?.closest("[data-grade-diaca]")) {
          e.preventDefault();
          desfazer();
        }
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [desfazer]);

  // Cola várias linhas TSV do Excel (colunas: SEI | Solicitante(s) | Descrição | Status? | Obs?  ou  Data | SEI | Solicitante(s) | Descrição | Status? | Obs?)
  const aoColarMulti = async (e: React.ClipboardEvent, indice: number) => {
    const texto = e.clipboardData.getData("text/plain");
    if (!texto.includes("\n")) return;
    e.preventDefault();
    const linhasBrutas = texto
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (linhasBrutas.length === 0) return;

    const novas: LinhaGrade[] = linhasBrutas.map((bruta) => {
      const cols = bruta.split("\t").map((c) => c.trim());
      // Detecta se a primeira coluna parece data (dd/mm ou aaaa-mm-dd)
      const primeiraEhData = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?)$/.test(cols[0] ?? "");
      const off = primeiraEhData ? 1 : 0;
      return {
        uid: `cola-${++seqGrade}`,
        numero: null,
        data_registro: primeiraEhData ? normalizarDataColada(cols[0]) : hojeISO(),
        processo_sei: cols[off] ?? "",
        nomes: cols[off + 1] ?? "",
        descricao: cols[off + 2] ?? "",
        status: normalizarStatusColado(cols[off + 3]),
        observacoes: cols[off + 4] ?? "",
        estado: "editado",
      };
    });

    setLinhas((prev) => {
      const antes = prev.slice(0, indice);
      const depois = prev.slice(indice).filter((x) => x.id || x.processo_sei.trim() || x.descricao.trim());
      return [...antes, ...novas, ...depois, novaLinhaGrade()];
    });

    // Salva cada linha válida individualmente e destaca as inválidas
    let salvas = 0;
    let invalidas = 0;
    for (const item of novas) {
      const err = validarLocal(item, tipoPadrao);
      if (err) {
        invalidas++;
        setLinhas((prev) => prev.map((x) => (x.uid === item.uid ? { ...x, estado: "erro", erro: err } : x)));
      } else {
        await salvarLinha(item);
        salvas++;
      }
    }
    if (invalidas > 0) {
      toast.warning(`${salvas} linha(s) salva(s); ${invalidas} linha(s) inválida(s) destacada(s) para correção.`);
    } else {
      toast.success(`${salvas} linha(s) colada(s) e salva(s).`);
    }
  };

  const moverFoco = (e: React.KeyboardEvent<HTMLInputElement>, linhaIdx: number, colIdx: number) => {
    if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const proxLinha = e.key === "ArrowUp" ? linhaIdx - 1 : linhaIdx + 1;
    const alvo = document.querySelector<HTMLInputElement>(`[data-cel="${proxLinha}-${colIdx}"]`);
    alvo?.focus();
    alvo?.select();
  };

  return (
    <div data-grade-diaca className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
        <p className="text-muted-foreground">
          <strong>Modo grade:</strong> edite direto nas células, use <kbd className="rounded border bg-background px-1">Tab</kbd> /{" "}
          <kbd className="rounded border bg-background px-1">Enter</kbd> / setas, cole várias linhas do Excel com{" "}
          <kbd className="rounded border bg-background px-1">Ctrl+V</kbd> (colunas: SEI, Solicitante, Descrição, Status, Observações) e
          desfaça com <kbd className="rounded border bg-background px-1">Ctrl+Z</kbd>.
        </p>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="xs" disabled={pilhaUndo.length === 0} onClick={desfazer}>
            <Undo2 aria-hidden /> Desfazer ({pilhaUndo.length})
          </Button>
          <Button type="button" variant="outline" size="xs" onClick={() => setLinhas((p) => [...p, novaLinhaGrade()])}>
            <Plus aria-hidden /> Nova linha
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full border-collapse text-sm" role="grid" aria-label="Grade editável de solicitações">
          <thead>
            <tr className="border-b bg-muted/50 text-left text-xs">
              <th className="w-12 px-2 py-2">N°</th>
              <th className="w-36 px-2 py-2">Data</th>
              <th className="w-36 px-2 py-2">SEI</th>
              <th className="min-w-52 px-2 py-2">Solicitante(s)</th>
              <th className="min-w-64 px-2 py-2">Descrição</th>
              <th className="w-36 px-2 py-2">Status</th>
              <th className="min-w-44 px-2 py-2">Observações</th>
              <th className="w-24 px-2 py-2">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {linhas.map((l, rIdx) => {
              const bloqueado = l.status === "cancelada" || l.status === "parcialmente_cancelada";
              return (
                <tr key={l.uid} className={l.estado === "erro" ? "bg-status-cancelada-bg/35" : ""}>
                  <td className="tabular px-2 py-1 text-xs text-muted-foreground">
                    {l.numero ? String(l.numero).padStart(2, "0") : "—"}
                  </td>
                  <td className="p-1">
                    <Input
                      type="date"
                      data-cel={`${rIdx}-0`}
                      className="h-8 text-xs"
                      value={l.data_registro}
                      onChange={(e) => alterarCampo(l.uid, "data_registro", e.target.value)}
                      onBlur={() => void salvarLinha(linhasRef.current.find((x) => x.uid === l.uid) ?? l)}
                      onKeyDown={(e) => moverFoco(e, rIdx, 0)}
                    />
                  </td>
                  <td className="p-1">
                    <Input
                      data-cel={`${rIdx}-1`}
                      className="h-8 font-mono text-xs"
                      placeholder="26.000107-4"
                      value={l.processo_sei}
                      onPaste={(e) => void aoColarMulti(e, rIdx)}
                      onChange={(e) => alterarCampo(l.uid, "processo_sei", e.target.value)}
                      onBlur={() => void salvarLinha(linhasRef.current.find((x) => x.uid === l.uid) ?? l)}
                      onKeyDown={(e) => moverFoco(e, rIdx, 1)}
                    />
                  </td>
                  <td className="p-1">
                    <Input
                      data-cel={`${rIdx}-2`}
                      className="h-8 text-xs"
                      placeholder="Nomes separados por vírgula"
                      value={l.nomes}
                      onPaste={(e) => void aoColarMulti(e, rIdx)}
                      onChange={(e) => alterarCampo(l.uid, "nomes", e.target.value)}
                      onBlur={() => void salvarLinha(linhasRef.current.find((x) => x.uid === l.uid) ?? l)}
                      onKeyDown={(e) => moverFoco(e, rIdx, 2)}
                    />
                  </td>
                  <td className="p-1">
                    <Input
                      data-cel={`${rIdx}-3`}
                      className="h-8 text-xs"
                      placeholder="Descrição do evento ou registro"
                      value={l.descricao}
                      onPaste={(e) => void aoColarMulti(e, rIdx)}
                      onChange={(e) => alterarCampo(l.uid, "descricao", e.target.value)}
                      onBlur={() => void salvarLinha(linhasRef.current.find((x) => x.uid === l.uid) ?? l)}
                      onKeyDown={(e) => moverFoco(e, rIdx, 3)}
                    />
                  </td>
                  <td className="p-1">
                    {bloqueado ? (
                      <span className="px-2 text-xs text-status-cancelada">{ROTULO_STATUS[l.status]}</span>
                    ) : (
                      <Select
                        value={l.status}
                        onValueChange={(v) => alterarCampo(l.uid, "status", v, true)}
                      >
                        <SelectTrigger size="sm" className="h-8 text-xs" aria-label="Status da linha">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pendente">Pendente</SelectItem>
                          <SelectItem value="em_andamento">Em andamento</SelectItem>
                          <SelectItem value="entregue">Entregue</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </td>
                  <td className="p-1">
                    <Input
                      data-cel={`${rIdx}-4`}
                      className="h-8 text-xs"
                      placeholder="Observações"
                      value={l.observacoes}
                      onChange={(e) => alterarCampo(l.uid, "observacoes", e.target.value)}
                      onBlur={() => void salvarLinha(linhasRef.current.find((x) => x.uid === l.uid) ?? l)}
                      onKeyDown={(e) => moverFoco(e, rIdx, 4)}
                    />
                  </td>
                  <td className="px-2 py-1 text-xs">
                    {l.estado === "salvando" && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Salvando
                      </span>
                    )}
                    {l.estado === "salvo" && l.id && (
                      <span className="inline-flex items-center gap-1 text-status-entregue">
                        <Check className="size-3.5" aria-hidden /> Salvo
                      </span>
                    )}
                    {l.estado === "erro" && (
                      <span className="inline-flex items-center gap-1 text-destructive" title={l.erro}>
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden />
                        <span className="max-w-24 truncate">{l.erro}</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
