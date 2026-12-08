import { addDays } from "date-fns";
import { obterSessao } from "@/features/sessao/sessao";
import { dataLocal, hojeISO, paraISO } from "@/lib/datas";
import { createClient } from "@/lib/supabase/server";
import { PainelView } from "@/features/painel/painel-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaPainel({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();

  const hoje = hojeISO();
  const em30Dias = paraISO(addDays(dataLocal(hoje), 30));
  const mesParam = Number(str(sp.mes));
  const mesPadrao =
    Number.isInteger(mesParam) && mesParam >= 1 && mesParam <= 12
      ? mesParam
      : Number(hoje.slice(0, 4)) === sessao.exercicio
        ? Number(hoje.slice(5, 7))
        : 12;

  const [consRes, pendRes, pendCountRes, proxEvRes, topEvRes, recSolRes, recCancRes, confRes] = await Promise.all([
    supabase.from("vw_consolidacao_mensal").select("*").eq("ano", sessao.exercicio).order("mes"),
    supabase
      .from("vw_solicitacoes_resumo")
      .select("id, numero, processo_sei, data_registro, descricao, evento_nome, quantidade_pessoas, nomes")
      .eq("ano", sessao.exercicio)
      .eq("status", "pendente")
      .order("data_registro", { ascending: true })
      .limit(10),
    supabase
      .from("solicitacoes")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("ano", sessao.exercicio)
      .eq("status", "pendente"),
    supabase
      .from("vw_eventos_resumo")
      .select("id, nome, data_inicio, data_fim, cidade, uf, pessoas_ativas, cancelado")
      .eq("cancelado", false)
      .gte("data_inicio", hoje)
      .lte("data_inicio", em30Dias)
      .order("data_inicio", { ascending: true })
      .limit(10),
    supabase
      .from("vw_eventos_resumo")
      .select("id, nome, data_inicio, data_fim, cidade, uf, pessoas_ativas, pessoas_total")
      .gte("data_inicio", `${sessao.exercicio}-01-01`)
      .lte("data_inicio", `${sessao.exercicio}-12-31`)
      .gt("pessoas_total", 0)
      .order("pessoas_total", { ascending: false })
      .limit(8),
    supabase
      .from("vw_solicitacoes_resumo")
      .select("id, processo_sei, tipo, descricao, quantidade_pessoas, status, created_at")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("vw_cancelamentos_resumo")
      .select("id, processo_sei, evento_nome, quantidade_pessoas, created_at, desfeito_em")
      .order("created_at", { ascending: false })
      .limit(4),
    supabase.from("configuracoes").select("valor").eq("chave", "dias_alerta_pendencia").maybeSingle(),
  ]);

  // Se o mês padrão estiver vazio mas existirem dados no ano e não houve escolha na URL, usa o último mês com movimento
  const cons = consRes.data ?? [];
  const mesInicial =
    mesParam >= 1 && mesParam <= 12
      ? mesParam
      : cons.some((c) => c.mes === mesPadrao) || cons.length === 0
        ? mesPadrao
        : cons[cons.length - 1].mes;

  const atividades = [
    ...(recSolRes.data ?? []).map((s) => ({
      id: `s-${s.id}`,
      tipo: "solicitacao" as const,
      titulo: `SEI ${s.processo_sei} (${s.quantidade_pessoas}p)`,
      detalhe: s.descricao,
      quando: s.created_at,
      href: `/solicitacoes?ver=${s.id}`,
    })),
    ...(recCancRes.data ?? []).map((c) => ({
      id: `c-${c.id}`,
      tipo: "cancelamento" as const,
      titulo: `Cancelamento SEI ${c.processo_sei} (${c.quantidade_pessoas}p)`,
      detalhe: c.evento_nome ?? (c.desfeito_em ? "Desfeito" : "Cancelamento ativo"),
      quando: c.created_at,
      href: `/cancelamentos?sei=${c.processo_sei}`,
    })),
  ]
    .sort((a, b) => b.quando.localeCompare(a.quando))
    .slice(0, 8);

  return (
    <PainelView
      exercicio={sessao.exercicio}
      mesSelecionado={mesInicial}
      consolidacao={cons}
      totalPendentes={pendCountRes.count ?? 0}
      pendenciasAntigas={pendRes.data ?? []}
      proximosEventos={proxEvRes.data ?? []}
      eventosMaisParticipantes={topEvRes.data ?? []}
      ultimasAtividades={atividades}
      diasAlerta={Number(confRes.data?.valor ?? 5) || 5}
      erroPermissao={str(sp.erro) === "permissao"}
    />
  );
}
