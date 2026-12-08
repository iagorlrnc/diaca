"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Confirmar } from "@/components/comum/confirmar";
import { useSessao } from "@/components/layout/sessao-context";
import { Button } from "@/components/ui/button";
import { formatarDataHora } from "@/lib/datas";
import { createClient } from "@/lib/supabase/client";
import type { Anexo } from "@/lib/supabase/database.types";
import { enviarAnexo, excluirAnexo, obterUrlAnexo } from "./actions";

function formatarTamanho(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PainelAnexos({ entidade, entidadeId }: { entidade: Anexo["entidade"]; entidadeId: string }) {
  const { pode } = useSessao();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);

  const chave = ["anexos", entidade, entidadeId];
  const { data: anexos = [], isLoading } = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("anexos")
        .select("*")
        .eq("entidade", entidade)
        .eq("entidade_id", entidadeId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const subirArquivos = async (arquivos: FileList | File[]) => {
    const lista = Array.from(arquivos);
    if (lista.length === 0) return;
    setEnviando(true);
    let okCount = 0;
    for (const arq of lista) {
      const fd = new FormData();
      fd.set("entidade", entidade);
      fd.set("entidade_id", entidadeId);
      fd.set("arquivo", arq);
      const r = await enviarAnexo(fd);
      if (r.ok) okCount++;
      else toast.error(`${arq.name}: ${r.erro}`);
    }
    setEnviando(false);
    if (okCount > 0) {
      toast.success(okCount === 1 ? "Anexo enviado." : `${okCount} anexos enviados.`);
      void qc.invalidateQueries({ queryKey: chave });
    }
  };

  const baixar = async (id: string) => {
    const r = await obterUrlAnexo(id);
    if (!r.ok) return toast.error(r.erro);
    window.open(r.dados.url, "_blank", "noopener,noreferrer");
  };

  const remover = async (id: string) => {
    const r = await excluirAnexo(id);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success("Anexo excluído.");
    void qc.invalidateQueries({ queryKey: chave });
  };

  return (
    <div className="space-y-3">
      {pode("escrever") && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            void subirArquivos(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
            arrastando ? "border-primary bg-accent/40" : "border-border"
          }`}
        >
          <Upload className="size-5 text-muted-foreground" aria-hidden />
          <div className="text-sm">
            <span className="font-medium">Arraste arquivos aqui</span> ou{" "}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={enviando}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              selecione do computador
            </button>
          </div>
          <p className="text-xs text-muted-foreground">PDF, imagens, DOCX ou XLSX — até 10 MB por arquivo.</p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.docx,.xlsx"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void subirArquivos(e.target.files);
              e.target.value = "";
            }}
          />
          {enviando && <p className="text-xs text-primary">Enviando…</p>}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando anexos…</p>
      ) : anexos.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          <Paperclip className="size-4" aria-hidden />
          Nenhum anexo vinculado.
        </div>
      ) : (
        <ul className="divide-y rounded-lg border">
          {anexos.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.nome_arquivo}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatarTamanho(a.tamanho_bytes)} · {formatarDataHora(a.created_at)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="icon-sm" onClick={() => baixar(a.id)} aria-label={`Baixar ${a.nome_arquivo}`}>
                  <Download />
                </Button>
                {pode("exclusao_definitiva") && (
                  <Confirmar
                    titulo="Excluir anexo"
                    descricao={`O arquivo "${a.nome_arquivo}" será removido permanentemente.`}
                    textoConfirmar="Excluir"
                    aoConfirmar={() => remover(a.id)}
                    gatilho={
                      <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Excluir ${a.nome_arquivo}`}>
                        <Trash2 />
                      </Button>
                    }
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
