import { Ban, CheckCircle2, CircleDashed, Clock, Loader, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { ROTULO_STATUS } from "@/lib/rotulos";
import type { StatusSolicitacao } from "@/lib/supabase/database.types";

const ESTILO: Record<StatusSolicitacao, { classe: string; icone: typeof Clock }> = {
  pendente: { classe: "bg-status-pendente-bg text-status-pendente", icone: Clock },
  em_andamento: { classe: "bg-status-andamento-bg text-status-andamento", icone: Loader },
  entregue: { classe: "bg-status-entregue-bg text-status-entregue", icone: CheckCircle2 },
  parcialmente_cancelada: { classe: "bg-status-cancelada-bg text-status-cancelada", icone: CircleDashed },
  cancelada: { classe: "bg-status-cancelada-bg text-status-cancelada", icone: Ban },
};

export function StatusBadge({ status, className }: { status: StatusSolicitacao; className?: string }) {
  const { classe, icone: Icone } = ESTILO[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", classe, className)}>
      <Icone className="size-3.5" aria-hidden />
      {ROTULO_STATUS[status]}
    </span>
  );
}

export function SeloAtrasada({ dias }: { dias: number }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-status-pendente/40 px-1.5 py-0.5 text-[11px] font-medium text-status-pendente"
      title={`Pendente há ${dias} dias`}
    >
      <TriangleAlert className="size-3" aria-hidden />
      Atrasada
    </span>
  );
}

export function SeloSituacao({ ativo, rotuloAtivo = "Ativo", rotuloInativo = "Desfeito" }: { ativo: boolean; rotuloAtivo?: string; rotuloInativo?: string }) {
  return ativo ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-status-cancelada">
      <Ban className="size-3.5" aria-hidden />
      {rotuloAtivo}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CircleDashed className="size-3.5" aria-hidden />
      {rotuloInativo}
    </span>
  );
}
