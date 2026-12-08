"use client";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Ticket, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { formatarPeriodo } from "@/lib/datas";
import { mascararSei } from "@/lib/sei";
import { createClient } from "@/lib/supabase/client";
import { termoBusca } from "@/lib/texto";

function useDebounce<T>(valor: T, ms = 250) {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

/** Busca global (Ctrl+K ou /) por número de SEI, pessoa e evento, com resultados agrupados. */
export function BuscaGlobal({ aberta, setAberta }: { aberta: boolean; setAberta: (v: boolean) => void }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const termo = useDebounce(texto.trim());

  const { data, isFetching } = useQuery({
    queryKey: ["busca-global", termo],
    enabled: termo.length >= 2,
    queryFn: async () => {
      const supabase = createClient();
      const digitos = termo.replace(/\D/g, "");
      const ehSei = digitos.length >= 3 && /^[\d.\-\s]+$/.test(termo);
      const t = termoBusca(termo);
      const [sol, pes, eve] = await Promise.all([
        ehSei
          ? supabase
              .from("solicitacoes")
              .select("id, numero, processo_sei, descricao, data_registro")
              .is("deleted_at", null)
              .like("processo_sei", `%${mascararSei(digitos).replace(/[%_]/g, "")}%`)
              .order("data_registro", { ascending: false })
              .limit(8)
          : Promise.resolve({ data: [] as { id: string; numero: number | null; processo_sei: string; descricao: string; data_registro: string }[] }),
        supabase.from("pessoas").select("id, nome, tipo").ilike("nome_busca", `%${t}%`).order("nome").limit(8),
        supabase.from("eventos").select("id, nome, data_inicio, data_fim").ilike("nome_busca", `%${t}%`).order("data_inicio", { ascending: false }).limit(8),
      ]);
      return { solicitacoes: sol.data ?? [], pessoas: pes.data ?? [], eventos: eve.data ?? [] };
    },
  });

  const ir = (href: string) => {
    setAberta(false);
    setTexto("");
    router.push(href);
  };

  return (
    <CommandDialog open={aberta} onOpenChange={setAberta} title="Busca global" description="Busque por número de SEI, pessoa ou evento">
      <Command shouldFilter={false}>
        <CommandInput value={texto} onValueChange={setTexto} placeholder="Digite um SEI (26.000107-4), nome ou evento…" />
        <CommandList>
          <CommandEmpty>{termo.length < 2 ? "Digite ao menos 2 caracteres." : isFetching ? "Buscando…" : "Nada encontrado."}</CommandEmpty>
          {data && data.solicitacoes.length > 0 && (
            <CommandGroup heading="Processos SEI">
              {data.solicitacoes.map((s) => (
                <CommandItem key={s.id} value={`sol-${s.id}`} onSelect={() => ir(`/processos?sei=${s.processo_sei}`)}>
                  <ClipboardList aria-hidden />
                  <span className="tabular font-medium">{s.processo_sei}</span>
                  <span className="truncate text-muted-foreground">{s.descricao}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {data && data.pessoas.length > 0 && (
            <CommandGroup heading="Pessoas">
              {data.pessoas.map((p) => (
                <CommandItem key={p.id} value={`pes-${p.id}`} onSelect={() => ir(`/pessoas?ver=${p.id}`)}>
                  <User aria-hidden />
                  {p.nome}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {data && data.eventos.length > 0 && (
            <CommandGroup heading="Eventos">
              {data.eventos.map((e) => (
                <CommandItem key={e.id} value={`eve-${e.id}`} onSelect={() => ir(`/eventos?ver=${e.id}`)}>
                  <Ticket aria-hidden />
                  <span className="truncate">{e.nome}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatarPeriodo(e.data_inicio, e.data_fim)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
