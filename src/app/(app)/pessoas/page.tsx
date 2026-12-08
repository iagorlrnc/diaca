import { lerPaginacao } from "@/components/comum/paginacao";
import { obterSessao } from "@/features/sessao/sessao";
import { pode } from "@/lib/permissoes";
import { createClient } from "@/lib/supabase/server";
import type { PessoaResumo, TipoPessoa } from "@/lib/supabase/database.types";
import { termoBusca } from "@/lib/texto";
import { PessoasView } from "@/features/pessoas/pessoas-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaPessoas({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();
  const { pagina, porPagina, de, ate } = lerPaginacao(sp);

  const q = str(sp.q).trim();
  const tipo = str(sp.tipo) as TipoPessoa | "";
  const situacao = str(sp.situacao) || "ativos";
  const ordem = str(sp.ordem) || "nome";
  const verId = str(sp.ver);

  let consulta = supabase.from("vw_pessoas_resumo").select("*", { count: "exact" });
  if (q) consulta = consulta.ilike("nome_busca", `%${termoBusca(q)}%`);
  if (tipo) consulta = consulta.eq("tipo", tipo);
  if (situacao === "ativos") consulta = consulta.eq("ativo", true);
  else if (situacao === "inativos") consulta = consulta.eq("ativo", false);

  if (ordem === "participacoes") consulta = consulta.order("qtd_participacoes", { ascending: false }).order("nome");
  else if (ordem === "recente") consulta = consulta.order("ultima_participacao", { ascending: false, nullsFirst: false }).order("nome");
  else consulta = consulta.order("nome", { ascending: true });

  const [{ data, count }, similaresRes, detalheRes] = await Promise.all([
    consulta.range(de, ate),
    pode(sessao.papel, "fundir_cadastros")
      ? supabase.rpc("pessoas_similares", { p_limite: 0.78 })
      : Promise.resolve({ data: [] as { pessoa_a: string; nome_a: string; pessoa_b: string; nome_b: string; similaridade: number }[] }),
    verId
      ? supabase.from("vw_pessoas_resumo").select("*").eq("id", verId).maybeSingle()
      : Promise.resolve({ data: null as PessoaResumo | null }),
  ]);

  return (
    <PessoasView
      pessoas={data ?? []}
      total={count ?? 0}
      pagina={pagina}
      porPagina={porPagina}
      similares={similaresRes.data ?? []}
      detalheInicial={detalheRes.data ?? null}
      abrirNovo={str(sp.novo) === "1"}
      filtros={{ q, tipo, situacao, ordem }}
    />
  );
}
