import { lerPaginacao } from "@/components/comum/paginacao";
import { obterSessao } from "@/features/sessao/sessao";
import { pode } from "@/lib/permissoes";
import { createClient } from "@/lib/supabase/server";
import type { EventoResumo, ModalidadeEvento, TipoEvento } from "@/lib/supabase/database.types";
import { termoBusca } from "@/lib/texto";
import { EventosView } from "@/features/eventos/eventos-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaEventos({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();
  const { pagina, porPagina, de, ate } = lerPaginacao(sp);

  const q = str(sp.q).trim();
  const tipo = str(sp.tipo) as TipoEvento | "";
  const modalidade = str(sp.modalidade) as ModalidadeEvento | "";
  const situacao = str(sp.situacao) || "todos";
  const ordem = str(sp.ordem) || "data_desc";
  const verId = str(sp.ver);

  let consulta = supabase.from("vw_eventos_resumo").select("*", { count: "exact" });
  if (q) consulta = consulta.ilike("nome_busca", `%${termoBusca(q)}%`);
  if (tipo) consulta = consulta.eq("tipo", tipo);
  if (modalidade) consulta = consulta.eq("modalidade", modalidade);
  if (situacao === "ativos") consulta = consulta.eq("cancelado", false);
  else if (situacao === "cancelados") consulta = consulta.eq("cancelado", true);
  else if (situacao === "sem_data") consulta = consulta.is("data_inicio", null);

  if (ordem === "nome") consulta = consulta.order("nome", { ascending: true });
  else if (ordem === "pessoas") consulta = consulta.order("pessoas_ativas", { ascending: false }).order("nome");
  else if (ordem === "data_asc") consulta = consulta.order("data_inicio", { ascending: true, nullsFirst: false });
  else consulta = consulta.order("data_inicio", { ascending: false, nullsFirst: false });

  const [{ data, count }, similaresRes, motivosRes, detalheRes] = await Promise.all([
    consulta.range(de, ate),
    pode(sessao.papel, "fundir_cadastros")
      ? supabase.rpc("eventos_similares", { p_limite: 0.55 })
      : Promise.resolve({ data: [] as { evento_a: string; nome_a: string; evento_b: string; nome_b: string; similaridade: number }[] }),
    supabase.from("motivos_cancelamento").select("id, nome").eq("ativo", true).order("id"),
    verId
      ? supabase.from("vw_eventos_resumo").select("*").eq("id", verId).maybeSingle()
      : Promise.resolve({ data: null as EventoResumo | null }),
  ]);

  return (
    <EventosView
      eventos={data ?? []}
      total={count ?? 0}
      pagina={pagina}
      porPagina={porPagina}
      similares={similaresRes.data ?? []}
      motivos={motivosRes.data ?? []}
      detalheInicial={detalheRes.data ?? null}
      abrirNovo={str(sp.novo) === "1"}
      filtros={{ q, tipo, modalidade, situacao, ordem }}
    />
  );
}
