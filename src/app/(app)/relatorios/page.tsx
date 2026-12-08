import { obterSessao } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import { RelatoriosView } from "@/features/relatorios/relatorios-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaRelatorios({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();

  const [eventosRes, pessoasRes, confRes] = await Promise.all([
    supabase.from("eventos").select("id, nome, data_inicio, data_fim").order("data_inicio", { ascending: false }).limit(500),
    supabase.from("pessoas").select("id, nome, tipo").order("nome").limit(1000),
    supabase.from("configuracoes").select("chave, valor").in("chave", ["orgao_nome", "dias_alerta_pendencia"]),
  ]);

  const confMapa = Object.fromEntries((confRes.data ?? []).map((c) => [c.chave, c.valor]));

  return (
    <RelatoriosView
      exercicio={sessao.exercicio}
      orgaoNome={String(confMapa.orgao_nome ?? "Tribunal de Contas")}
      diasAlerta={Number(confMapa.dias_alerta_pendencia ?? 5) || 5}
      relatorioInicial={str(sp.tipo) || "mensal"}
      eventos={eventosRes.data ?? []}
      pessoas={pessoasRes.data ?? []}
    />
  );
}
