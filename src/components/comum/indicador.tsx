import Link from "next/link";
import { cn } from "@/lib/utils";

export function Indicador({
  titulo,
  valor,
  detalhe,
  href,
  icone: Icone,
  ativo,
  className,
}: {
  titulo: string;
  valor: React.ReactNode;
  detalhe?: React.ReactNode;
  href?: string;
  icone?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  ativo?: boolean;
  className?: string;
}) {
  const corpo = (
    <div
      className={cn(
        "flex h-full flex-col gap-1 rounded-lg border bg-card p-4 shadow-xs transition-colors",
        href && "hover:border-primary/50 hover:bg-muted/40",
        ativo && "border-primary ring-1 ring-primary",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{titulo}</span>
        {Icone && <Icone className="size-4" aria-hidden />}
      </div>
      <div className="tabular text-2xl font-semibold">{valor}</div>
      {detalhe && <div className="text-xs text-muted-foreground">{detalhe}</div>}
    </div>
  );
  return href ? (
    <Link href={href} aria-current={ativo ? "true" : undefined} className="block rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
      {corpo}
    </Link>
  ) : (
    corpo
  );
}
