import { lerPaginacao } from "@/components/comum/paginacao";
import { obterSessao } from "@/features/sessao/sessao";
import { limitesMes } from "@/lib/datas";
import { createClient } from "@/lib/supabase/server";
import type { SolicitacaoResumo } from "@/lib/supabase/database.types";
import { termoBusca } from "@/lib/texto";
import { CancelamentosView } from "@/features/cancelamentos/cancelamentos-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaCancelamentos({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();
  const { pagina, porPagina, de: rangeDe, ate: rangeAte } = lerPaginacao(sp);

  const q = str(sp.q).trim();
  const mes = str(sp.mes);
  const motivo = str(sp.motivo);
  const situacao = str(sp.situacao) || "ativos";
  const de = str(sp.de);
  const ate = str(sp.ate);
  const sei = str(sp.sei).trim();
  const evento = str(sp.evento);
  const pessoa = str(sp.pessoa);
  const solInicialId = str(sp.solicitacao);
  const abrirNovo = str(sp.novo) === "1" || Boolean(solInicialId);

  const inicioAno = `${sessao.exercicio}-01-01`;
  const fimAno = `${sessao.exercicio}-12-31`;
  const intervaloMes = mes && Number(mes) >= 1 && Number(mes) <= 12 ? limitesMes(sessao.exercicio, Number(mes)) : null;

  let listaQ = supabase
    .from("vw_cancelamentos_resumo")
    .select("*", { count: "exact" })
    .gte("data_cancelamento", intervaloMes?.inicio ?? inicioAno)
    .lte("data_cancelamento", intervaloMes?.fim ?? fimAno);

  let resumoQ = supabase
    .from("vw_cancelamentos_resumo")
    .select("quantidade_pessoas, motivo_nome, desfeito_em")
    .gte("data_cancelamento", intervaloMes?.inicio ?? inicioAno)
    .lte("data_cancelamento", intervaloMes?.fim ?? fimAno);

  if (situacao === "ativos") {
    listaQ = listaQ.is("desfeito_em", null);
    resumoQ = resumoQ.is("desfeito_em", null);
  } else if (situacao === "desfeitos") {
    listaQ = listaQ.not("desfeito_em", "is", null);
    resumoQ = resumoQ.not("desfeito_em", "is", null);
  }
  if (motivo) {
    listaQ = listaQ.eq("motivo_id", Number(motivo));
    resumoQ = resumoQ.eq("motivo_id", Number(motivo));
  }
  if (de) {
    listaQ = listaQ.gte("data_cancelamento", de);
    resumoQ = resumoQ.gte("data_cancelamento", de);
  }
  if (ate) {
    listaQ = listaQ.lte("data_cancelamento", ate);
    resumoQ = resumoQ.lte("data_cancelamento", ate);
  }
  if (sei) {
    listaQ = listaQ.ilike("processo_sei", `%${sei}%`);
    resumoQ = resumoQ.ilike("processo_sei", `%${sei}%`);
  }
  if (evento) {
    listaQ = listaQ.eq("evento_id", evento);
    resumoQ = resumoQ.eq("evento_id", evento);
  }
  if (pessoa) {
    listaQ = listaQ.contains("pessoa_ids", [pessoa]);
    resumoQ = resumoQ.contains("pessoa_ids", [pessoa]);
  }
  if (q) {
    listaQ = listaQ.ilike("busca", `%${termoBusca(q)}%`);
    resumoQ = resumoQ.ilike("busca", `%${termoBusca(q)}%`);
  }

  let consQ = supabase.from("vw_consolidacao_mensal").select("informacao_academica, cancelamento").eq("ano", sessao.exercicio);
  if (mes && Number(mes) >= 1 && Number(mes) <= 12) consQ = consQ.eq("mes", Number(mes));

  const [{ data: itens, count }, resumoRes, consRes, motivosRes, usuariosRes, solRes] = await Promise.all([
    listaQ.order("data_cancelamento", { ascending: false }).order("created_at", { ascending: false }).range(rangeDe, rangeAte),
    resumoQ,
    consQ,
    supabase.from("motivos_cancelamento").select("id, nome").eq("ativo", true).order("id"),
    supabase.rpc("listar_usuarios"),
    solInicialId
      ? supabase.from("vw_solicitacoes_resumo").select("*").eq("id", solInicialId).maybeSingle()
      : Promise.resolve({ data: null as SolicitacaoResumo | null }),
  ]);

  const totalPessoas = (resumoRes.data ?? []).reduce((s, r) => s + r.quantidade_pessoas, 0);
  const contMotivos = new Map<string, number>();
  for (const r of resumoRes.data ?? []) {
    if (!r.desfeito_em && r.motivo_nome) {
      contMotivos.set(r.motivo_nome, (contMotivos.get(r.motivo_nome) ?? 0) + 1);
    }
  }
  const motivoMaisFrequente = Array.from(contMotivos.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

  const iaPeriodo = (consRes.data ?? []).reduce((s, r) => s + r.informacao_academica, 0);
  const cancPeriodo = (consRes.data ?? []).reduce((s, r) => s + r.cancelamento, 0);
  const taxaCancelamento = iaPeriodo > 0 ? (cancPeriodo / iaPeriodo) * 100 : 0;

  return (
    <CancelamentosView
      itens={itens ?? []}
      total={count ?? 0}
      totalPessoas={totalPessoas}
      pagina={pagina}
      porPagina={porPagina}
      exercicio={sessao.exercicio}
      indicadores={{
        registros: count ?? 0,
        pessoas: totalPessoas,
        motivoMaisFrequente,
        taxaCancelamento,
      }}
      motivos={motivosRes.data ?? []}
      usuarios={usuariosRes.data ?? []}
      solicitacaoInicial={solRes.data ?? null}
      abrirNovo={abrirNovo}
      filtros={{ q, mes, motivo, situacao, de, ate, sei }}
    />
  );
}
