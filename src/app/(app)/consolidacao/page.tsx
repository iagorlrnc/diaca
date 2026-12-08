import { obterSessao } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import { ConsolidacaoView } from "@/features/consolidacao/consolidacao-view";

export default async function PaginaConsolidacao() {
  const sessao = await obterSessao();
  const supabase = await createClient();

  const { data } = await supabase
    .from("vw_consolidacao_mensal")
    .select("*")
    .eq("ano", sessao.exercicio)
    .order("mes");

  return <ConsolidacaoView exercicio={sessao.exercicio} dados={data ?? []} />;
}
