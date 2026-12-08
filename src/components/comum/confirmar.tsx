"use client";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Confirmação para ações destrutivas; com `pedirMotivo`, exige um texto antes de confirmar. */
export function Confirmar({
  gatilho,
  titulo,
  descricao,
  textoConfirmar = "Confirmar",
  pedirMotivo,
  aoConfirmar,
}: {
  gatilho: React.ReactNode;
  titulo: string;
  descricao: React.ReactNode;
  textoConfirmar?: string;
  pedirMotivo?: string;
  aoConfirmar: (motivo: string) => void | Promise<void>;
}) {
  const [motivo, setMotivo] = useState("");
  const [aberto, setAberto] = useState(false);
  return (
    <AlertDialog open={aberto} onOpenChange={(v) => (setAberto(v), v || setMotivo(""))}>
      <AlertDialogTrigger asChild>{gatilho}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{descricao}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {pedirMotivo && (
          <div className="space-y-2">
            <Label htmlFor="motivo-confirmacao">{pedirMotivo}</Label>
            <Textarea id="motivo-confirmacao" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <AlertDialogAction
            disabled={Boolean(pedirMotivo) && motivo.trim().length < 3}
            onClick={async () => {
              await aoConfirmar(motivo.trim());
              setAberto(false);
            }}
          >
            {textoConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
