"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { salvarEvento } from "@/features/eventos/actions";
import { UFS } from "@/features/importacao/eventos";
import { formatarPeriodo } from "@/lib/datas";
import { opcoes, ROTULO_MODALIDADE, ROTULO_TIPO_EVENTO } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { ModalidadeEvento, TipoEvento } from "@/lib/supabase/database.types";
import { termoBusca } from "@/lib/texto";

export type EventoOpcao = {
  id: string;
  nome: string;
  data_inicio: string | null;
  data_fim: string | null;
  cidade: string | null;
  uf: string | null;
  pais: string;
  modalidade: ModalidadeEvento;
  sem_custo: boolean;
};

export function SeletorEvento({
  valor,
  aoMudar,
  placeholder = "Selecionar evento…",
  permitirCriar = true,
  permitirLimpar = true,
}: {
  valor: EventoOpcao | null;
  aoMudar: (e: EventoOpcao | null) => void;
  placeholder?: string;
  permitirCriar?: boolean;
  permitirLimpar?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoEvento>("congresso");
  const [modalidade, setModalidade] = useState<ModalidadeEvento>("presencial");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [salvando, setSalvando] = useState(false);
  const qc = useQueryClient();

  const { data: lista = [], isFetching } = useQuery({
    queryKey: ["seletor-eventos", busca],
    enabled: aberto,
    queryFn: async (): Promise<EventoOpcao[]> => {
      const supabase = createClient();
      let q = supabase
        .from("eventos")
        .select("id, nome, data_inicio, data_fim, cidade, uf, pais, modalidade, sem_custo")
        .order("data_inicio", { ascending: false, nullsFirst: false })
        .limit(30);
      const t = termoBusca(busca);
      if (t.length > 0) q = q.ilike("nome_busca", `%${t}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const iniciarCriacao = () => {
    setNome(busca.trim());
    setDataInicio("");
    setDataFim("");
    setCidade("");
    setUf("");
    setCriando(true);
  };

  const criar = async () => {
    setSalvando(true);
    const r = await salvarEvento({
      nome,
      tipo,
      modalidade,
      cidade: cidade || null,
      uf: uf || null,
      pais: "Brasil",
      data_inicio: dataInicio || null,
      data_fim: dataFim || null,
      sem_custo: false,
    });
    setSalvando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    const ev = r.dados.evento;
    toast.success(`Evento "${ev.nome}" cadastrado.`);
    void qc.invalidateQueries({ queryKey: ["seletor-eventos"] });
    aoMudar({
      id: ev.id,
      nome: ev.nome,
      data_inicio: ev.data_inicio,
      data_fim: ev.data_fim,
      cidade: ev.cidade,
      uf: ev.uf,
      pais: ev.pais,
      modalidade: ev.modalidade,
      sem_custo: ev.sem_custo,
    });
    setCriando(false);
    setAberto(false);
  };

  return (
    <div className="flex items-center gap-1">
      <Popover open={aberto} onOpenChange={(v) => (setAberto(v), v || setCriando(false))}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" role="combobox" aria-expanded={aberto} className="w-full justify-between font-normal">
            <span className="truncate">
              {valor ? (
                <>
                  {valor.nome}{" "}
                  <span className="text-xs text-muted-foreground">({formatarPeriodo(valor.data_inicio, valor.data_fim)})</span>
                </>
              ) : (
                <span className="text-muted-foreground">{placeholder}</span>
              )}
            </span>
            <ChevronsUpDown className="size-4 opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-96 p-0">
          <Command shouldFilter={false}>
            <CommandInput value={busca} onValueChange={setBusca} placeholder="Buscar evento…" />
            <CommandList>
              <CommandEmpty>{isFetching ? "Buscando…" : "Nenhum evento encontrado."}</CommandEmpty>
              <CommandGroup>
                {lista.map((e) => (
                  <CommandItem
                    key={e.id}
                    value={e.id}
                    onSelect={() => {
                      aoMudar(e);
                      setAberto(false);
                    }}
                  >
                    <Check className={`size-4 shrink-0 ${valor?.id === e.id ? "opacity-100" : "opacity-0"}`} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{e.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatarPeriodo(e.data_inicio, e.data_fim)}
                        {e.cidade ? ` · ${e.cidade}${e.uf ? `/${e.uf}` : ""}` : ""}
                      </p>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>

          {permitirCriar &&
            (criando ? (
              <div className="space-y-2 border-t bg-muted/40 p-3">
                <p className="text-xs font-medium">Novo evento</p>
                <Input placeholder="Nome do evento" value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
                <div className="grid grid-cols-2 gap-2">
                  <Select value={tipo} onValueChange={(v) => setTipo(v as TipoEvento)}>
                    <SelectTrigger size="sm" aria-label="Tipo">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcoes(ROTULO_TIPO_EVENTO).map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={modalidade} onValueChange={(v) => setModalidade(v as ModalidadeEvento)}>
                    <SelectTrigger size="sm" aria-label="Modalidade">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcoes(ROTULO_MODALIDADE).map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" aria-label="Início" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
                  <Input type="date" aria-label="Fim" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Input className="col-span-2" placeholder="Cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} />
                  <Select value={uf || "_"} onValueChange={(v) => setUf(v === "_" ? "" : v)}>
                    <SelectTrigger size="sm" aria-label="UF">
                      <SelectValue placeholder="UF" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_">—</SelectItem>
                      {UFS.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end gap-1.5">
                  <Button type="button" variant="ghost" size="xs" onClick={() => setCriando(false)}>
                    Cancelar
                  </Button>
                  <Button type="button" size="xs" disabled={salvando || nome.trim().length < 3} onClick={criar}>
                    {salvando ? "Salvando…" : "Cadastrar"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="border-t p-1.5">
                <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={iniciarCriacao}>
                  <Plus aria-hidden /> Cadastrar novo evento{busca.trim() ? `: "${busca.trim()}"` : ""}
                </Button>
              </div>
            ))}
        </PopoverContent>
      </Popover>
      {permitirLimpar && valor && (
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => aoMudar(null)} aria-label="Limpar evento">
          <X />
        </Button>
      )}
    </div>
  );
}
