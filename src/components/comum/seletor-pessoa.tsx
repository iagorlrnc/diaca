"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { salvarPessoa } from "@/features/pessoas/actions";
import { opcoes, ROTULO_TIPO_PESSOA } from "@/lib/rotulos";
import { createClient } from "@/lib/supabase/client";
import type { TipoPessoa } from "@/lib/supabase/database.types";
import { pluralizar, termoBusca } from "@/lib/texto";

export type PessoaOpcao = { id: string; nome: string; tipo: TipoPessoa };

function useBuscarPessoas(busca: string, aberto: boolean) {
  return useQuery({
    queryKey: ["seletor-pessoas", busca],
    enabled: aberto,
    queryFn: async (): Promise<PessoaOpcao[]> => {
      const supabase = createClient();
      let q = supabase.from("pessoas").select("id, nome, tipo").eq("ativo", true).order("nome").limit(30);
      const t = termoBusca(busca);
      if (t.length > 0) q = q.ilike("nome_busca", `%${t}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

function FormInlinePessoa({
  nomeInicial,
  aoCriar,
  aoCancelar,
}: {
  nomeInicial: string;
  aoCriar: (p: PessoaOpcao) => void;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState(nomeInicial);
  const [tipo, setTipo] = useState<TipoPessoa>("servidor");
  const [salvando, setSalvando] = useState(false);

  const criar = async () => {
    setSalvando(true);
    const r = await salvarPessoa({ nome, tipo, ativo: true });
    setSalvando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(`Pessoa "${r.dados.nome}" cadastrada.`);
    aoCriar({ id: r.dados.id, nome: r.dados.nome, tipo: r.dados.tipo });
  };

  return (
    <div className="space-y-2 border-t bg-muted/40 p-2.5">
      <p className="text-xs font-medium">Nova pessoa</p>
      <Input
        placeholder="Nome completo"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        autoFocus
      />
      <Select value={tipo} onValueChange={(v) => setTipo(v as TipoPessoa)}>
        <SelectTrigger size="sm" aria-label="Tipo de pessoa">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opcoes(ROTULO_TIPO_PESSOA).map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex justify-end gap-1.5">
        <Button type="button" variant="ghost" size="xs" onClick={aoCancelar}>
          Cancelar
        </Button>
        <Button type="button" size="xs" disabled={salvando || nome.trim().length < 3} onClick={criar}>
          {salvando ? "Salvando…" : "Cadastrar e selecionar"}
        </Button>
      </div>
    </div>
  );
}

/** Seletor de uma única pessoa (com busca sem acento e criação inline opcional). */
export function SeletorPessoaUnica({
  valor,
  aoMudar,
  placeholder = "Selecionar pessoa…",
  permitirCriar = true,
  permitirLimpar = true,
}: {
  valor: PessoaOpcao | null;
  aoMudar: (p: PessoaOpcao | null) => void;
  placeholder?: string;
  permitirCriar?: boolean;
  permitirLimpar?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  const qc = useQueryClient();
  const { data: lista = [], isFetching } = useBuscarPessoas(busca, aberto);

  return (
    <div className="flex items-center gap-1">
      <Popover open={aberto} onOpenChange={(v) => (setAberto(v), v || setCriando(false))}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" role="combobox" aria-expanded={aberto} className="w-full justify-between font-normal">
            <span className="truncate">{valor ? valor.nome : <span className="text-muted-foreground">{placeholder}</span>}</span>
            <ChevronsUpDown className="size-4 opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0">
          <Command shouldFilter={false}>
            <CommandInput value={busca} onValueChange={setBusca} placeholder="Buscar por nome (sem acento)…" />
            <CommandList>
              <CommandEmpty>{isFetching ? "Buscando…" : "Nenhuma pessoa encontrada."}</CommandEmpty>
              <CommandGroup>
                {lista.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={p.id}
                    onSelect={() => {
                      aoMudar(p);
                      setAberto(false);
                    }}
                  >
                    <Check className={`size-4 ${valor?.id === p.id ? "opacity-100" : "opacity-0"}`} aria-hidden />
                    <span className="truncate">{p.nome}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{ROTULO_TIPO_PESSOA[p.tipo]}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
          {permitirCriar &&
            (criando ? (
              <FormInlinePessoa
                nomeInicial={busca.trim()}
                aoCancelar={() => setCriando(false)}
                aoCriar={(p) => {
                  void qc.invalidateQueries({ queryKey: ["seletor-pessoas"] });
                  aoMudar(p);
                  setCriando(false);
                  setAberto(false);
                }}
              />
            ) : (
              <div className="border-t p-1.5">
                <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => setCriando(true)}>
                  <Plus aria-hidden /> Cadastrar nova pessoa{busca.trim() ? `: "${busca.trim()}"` : ""}
                </Button>
              </div>
            ))}
        </PopoverContent>
      </Popover>
      {permitirLimpar && valor && (
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => aoMudar(null)} aria-label="Limpar pessoa">
          <X />
        </Button>
      )}
    </div>
  );
}

/** Seletor múltiplo de pessoas com chips, contador e criação inline. */
export function SeletorPessoas({
  valor,
  aoMudar,
  permitirCriar = true,
}: {
  valor: PessoaOpcao[];
  aoMudar: (pessoas: PessoaOpcao[]) => void;
  permitirCriar?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  const qc = useQueryClient();
  const { data: lista = [], isFetching } = useBuscarPessoas(busca, aberto);

  const ids = new Set(valor.map((p) => p.id));
  const alternar = (p: PessoaOpcao) => {
    if (ids.has(p.id)) aoMudar(valor.filter((x) => x.id !== p.id));
    else aoMudar([...valor, p]);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Popover open={aberto} onOpenChange={(v) => (setAberto(v), v || setCriando(false))}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" role="combobox" aria-expanded={aberto} className="w-full justify-between font-normal">
              <span className="truncate text-muted-foreground">Adicionar participante…</span>
              <ChevronsUpDown className="size-4 opacity-50" aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-0">
            <Command shouldFilter={false}>
              <CommandInput value={busca} onValueChange={setBusca} placeholder="Buscar participante…" />
              <CommandList>
                <CommandEmpty>{isFetching ? "Buscando…" : "Nenhuma pessoa encontrada."}</CommandEmpty>
                <CommandGroup>
                  {lista.map((p) => (
                    <CommandItem key={p.id} value={p.id} onSelect={() => alternar(p)}>
                      <Check className={`size-4 ${ids.has(p.id) ? "opacity-100" : "opacity-0"}`} aria-hidden />
                      <span className="truncate">{p.nome}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{ROTULO_TIPO_PESSOA[p.tipo]}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
            {permitirCriar &&
              (criando ? (
                <FormInlinePessoa
                  nomeInicial={busca.trim()}
                  aoCancelar={() => setCriando(false)}
                  aoCriar={(p) => {
                    void qc.invalidateQueries({ queryKey: ["seletor-pessoas"] });
                    if (!ids.has(p.id)) aoMudar([...valor, p]);
                    setCriando(false);
                    setBusca("");
                  }}
                />
              ) : (
                <div className="border-t p-1.5">
                  <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => setCriando(true)}>
                    <Plus aria-hidden /> Cadastrar nova pessoa{busca.trim() ? `: "${busca.trim()}"` : ""}
                  </Button>
                </div>
              ))}
          </PopoverContent>
        </Popover>
        <span className="tabular shrink-0 text-xs font-medium text-muted-foreground">
          {pluralizar(valor.length, "pessoa", "pessoas")}
        </span>
      </div>

      {valor.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {valor.map((p) => (
            <Badge key={p.id} variant="secondary" className="gap-1 pr-1">
              <span>{p.nome}</span>
              <button
                type="button"
                onClick={() => alternar(p)}
                className="rounded-sm p-0.5 hover:bg-muted-foreground/20"
                aria-label={`Remover ${p.nome}`}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
