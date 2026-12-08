import { GraduationCap } from "lucide-react";

export default function LayoutAutenticacao({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/60 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <GraduationCap className="size-6" aria-hidden />
          </div>
          <h1 className="text-xl font-semibold">DIACA — Secretaria Acadêmica</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
