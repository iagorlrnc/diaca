"use client";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatarDataHora } from "@/lib/datas";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";

const ROTULO_ACAO: Record<string, string> = {
  INSERT: "Criação",
  UPDATE: "Alteração",
  DELETE: "Exclusão",
};

const CAMPOS_IGNORADOS = new Set(["updated_at", "nome_busca"]);

function formatarValor(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** Comparação campo a campo entre antes e depois (destaca o que mudou). */
export function DiffAuditoria({ antes, depois }: { antes: Json | null; depois: Json | null }) {
  const a = (antes && typeof antes === "object" && !Array.isArray(antes) ? antes : {}) as Record<string, unknown>;
  const d = (depois && typeof depois === "object" && !Array.isArray(depois) ? depois : {}) as Record<string, unknown>;
  const chaves = Array.from(new Set([...Object.keys(a), ...Object.keys(d)])).filter((c) => !CAMPOS_IGNORADOS.has(c));

  const alterados = chaves.filter((c) => JSON.stringify(a[c] ?? null) !== JSON.stringify(d[c] ?? null));
  const exibir = alterados.length > 0 ? alterados : chaves;

  if (exibir.length === 0) return <p className="text-xs text-muted-foreground">Sem dados registrados.</p>;

  return (
    <div className="overflow-x-auto rounded-md border text-xs">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b bg-muted/50 text-left">
            <th className="px-2 py-1.5 font-medium">Campo</th>
            <th className="px-2 py-1.5 font-medium">Antes</th>
            <th className="px-2 py-1.5 font-medium">Depois</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {exibir.map((campo) => {
            const mudou = JSON.stringify(a[campo] ?? null) !== JSON.stringify(d[campo] ?? null);
            return (
              <tr key={campo} className={mudou ? "bg-status-pendente-bg/35" : ""}>
                <td className="px-2 py-1 font-mono font-medium">{campo}</td>
                <td className="max-w-64 break-words px-2 py-1 text-muted-foreground">{formatarValor(a[campo])}</td>
                <td className="max-w-64 break-words px-2 py-1 font-medium">{formatarValor(d[campo])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Aba Histórico reutilizada nos detalhes de Solicitações, Eventos e Pessoas. */
export function AbaHistorico({ tabela, registroId }: { tabela: string; registroId: string }) {
  const { data: itens = [], isLoading } = useQuery({
    queryKey: ["historico", tabela, registroId],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("historico_registro", { p_tabela: tabela, p_id: registroId });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando histórico…</p>;
  if (itens.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        <History className="size-4" aria-hidden />
        Nenhum evento de auditoria registrado.
      </div>
    );
  }

  return (
    <ol className="space-y-3">
      {itens.map((item) => (
        <li key={item.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Badge variant={item.acao === "DELETE" ? "destructive" : "secondary"}>{ROTULO_ACAO[item.acao] ?? item.acao}</Badge>
              <span className="font-medium">{item.usuario_nome ?? "Sistema"}</span>
            </div>
            <span className="tabular text-muted-foreground">{formatarDataHora(item.created_at)}</span>
          </div>
          <DiffAuditoria antes={item.dados_antes} depois={item.dados_depois} />
        </li>
      ))}
    </ol>
  );
}
