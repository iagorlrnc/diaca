import "server-only";
import { lerPaginacao } from "@/components/comum/paginacao";
import { obterSessao } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import type { SolicitacaoResumo, StatusSolicitacao, TipoRegistro } from "@/lib/supabase/database.types";
import { termoBusca } from "@/lib/texto";

export type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export type DadosPaginaSolicitacoes = {
  modo: "solicitacoes" | "registros";
  tipoAtivo: TipoRegistro | "todos";
  itens: SolicitacaoResumo[];
  total: number;
  totalPessoas: number;
  pagina: number;
  porPagina: number;
  contagensStatus: Record<"pendente" | "em_andamento" | "entregue" | "cancelada", number>;
  contagensTipos: Record<TipoRegistro, number>;
  usuarios: { id: string; nome: string; papel: string; ativo: boolean }[];
  diasAlerta: number;
  exercicio: number;
  detalheInicial: SolicitacaoResumo | null;
  eventoInicial: {
    id: string;
    nome: string;
    data_inicio: string | null;
    data_fim: string | null;
    cidade: string | null;
    uf: string | null;
    pais: string;
    modalidade: "presencial" | "online" | "hibrido";
    sem_custo: boolean;
  } | null;
  abrirNovo: boolean;
  dataInicial: string;
  filtros: {
    q: string;
    mes: string;
    status: string;
    evento: string;
    pessoa: string;
    sei: string;
    responsavel: string;
    de: string;
    ate: string;
    ordem: string;
  };
};

export async function carregarSolicitacoes(
  sp: SP,
  modo: "solicitacoes" | "registros",
): Promise<DadosPaginaSolicitacoes> {
  const sessao = await obterSessao();
  const supabase = await createClient();
  const { pagina, porPagina, de: rangeDe, ate: rangeAte } = lerPaginacao(sp);

  const tipoParam = str(sp.tipo) as TipoRegistro | "todos" | "";
  const tipoAtivo: TipoRegistro | "todos" =
    modo === "registros"
      ? tipoParam && tipoParam !== "informacao_academica" && tipoParam !== "todos"
        ? tipoParam
        : "registro_documentacao"
      : tipoParam || "informacao_academica";

  const q = str(sp.q).trim();
  const mes = str(sp.mes);
  const status = str(sp.status) as StatusSolicitacao | "";
  const evento = str(sp.evento);
  const pessoa = str(sp.pessoa);
  const sei = str(sp.sei).trim();
  const responsavel = str(sp.responsavel);
  const de = str(sp.de);
  const ate = str(sp.ate);
  const ordem = str(sp.ordem) || "data_desc";
  const verId = str(sp.ver);
  const abrirNovo = str(sp.novo) === "1";
  const dataInicial = str(sp.data);

  let listaQ = supabase.from("vw_solicitacoes_resumo").select("*", { count: "exact" }).eq("ano", sessao.exercicio);
  if (tipoAtivo !== "todos") listaQ = listaQ.eq("tipo", tipoAtivo);
  else if (modo === "registros") {
    listaQ = listaQ.in("tipo", ["registro_documentacao", "registro_atividade_educacional", "analise_documentacao"]);
  }
  if (mes && Number(mes) >= 1 && Number(mes) <= 12) listaQ = listaQ.eq("mes", Number(mes));
  if (status) {
    if (status === "cancelada") listaQ = listaQ.in("status", ["cancelada", "parcialmente_cancelada"]);
    else listaQ = listaQ.eq("status", status);
  }
  if (evento) listaQ = listaQ.eq("evento_id", evento);
  if (pessoa) listaQ = listaQ.contains("pessoa_ids", [pessoa]);
  if (sei) listaQ = listaQ.ilike("processo_sei", `%${sei}%`);
  if (responsavel) listaQ = listaQ.eq("responsavel_id", responsavel);
  if (de) listaQ = listaQ.gte("data_registro", de);
  if (ate) listaQ = listaQ.lte("data_registro", ate);
  if (q) listaQ = listaQ.ilike("busca", `%${termoBusca(q)}%`);

  if (ordem === "data_asc") listaQ = listaQ.order("data_registro", { ascending: true }).order("numero", { ascending: true });
  else if (ordem === "numero") listaQ = listaQ.order("mes", { ascending: false }).order("numero", { ascending: false });
  else if (ordem === "pessoas") listaQ = listaQ.order("quantidade_pessoas", { ascending: false }).order("data_registro", { ascending: false });
  else if (ordem === "sei") listaQ = listaQ.order("processo_sei", { ascending: true });
  else listaQ = listaQ.order("data_registro", { ascending: false }).order("numero", { ascending: false });

  let resumoQ = supabase.from("vw_solicitacoes_resumo").select("status, tipo, quantidade_pessoas").eq("ano", sessao.exercicio);
  if (mes && Number(mes) >= 1 && Number(mes) <= 12) resumoQ = resumoQ.eq("mes", Number(mes));
  if (evento) resumoQ = resumoQ.eq("evento_id", evento);
  if (pessoa) resumoQ = resumoQ.contains("pessoa_ids", [pessoa]);
  if (sei) resumoQ = resumoQ.ilike("processo_sei", `%${sei}%`);
  if (responsavel) resumoQ = resumoQ.eq("responsavel_id", responsavel);
  if (de) resumoQ = resumoQ.gte("data_registro", de);
  if (ate) resumoQ = resumoQ.lte("data_registro", ate);
  if (q) resumoQ = resumoQ.ilike("busca", `%${termoBusca(q)}%`);

  const [{ data: itens, count }, resumoRes, usuariosRes, confRes, detalheRes, eventoRes] = await Promise.all([
    listaQ.range(rangeDe, rangeAte),
    resumoQ,
    supabase.rpc("listar_usuarios"),
    supabase.from("configuracoes").select("valor").eq("chave", "dias_alerta_pendencia").maybeSingle(),
    verId
      ? supabase.from("vw_solicitacoes_resumo").select("*").eq("id", verId).maybeSingle()
      : Promise.resolve({ data: null as SolicitacaoResumo | null }),
    evento && abrirNovo
      ? supabase
          .from("eventos")
          .select("id, nome, data_inicio, data_fim, cidade, uf, pais, modalidade, sem_custo")
          .eq("id", evento)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const contagensStatus = { pendente: 0, em_andamento: 0, entregue: 0, cancelada: 0 };
  const contagensTipos: Record<TipoRegistro, number> = {
    informacao_academica: 0,
    registro_documentacao: 0,
    registro_atividade_educacional: 0,
    analise_documentacao: 0,
  };
  let totalPessoas = 0;

  for (const r of resumoRes.data ?? []) {
    contagensTipos[r.tipo]++;
    const casaTipo =
      tipoAtivo === "todos"
        ? modo === "solicitacoes" || r.tipo !== "informacao_academica"
        : r.tipo === tipoAtivo;
    if (!casaTipo) continue;

    if (r.status === "pendente") contagensStatus.pendente++;
    else if (r.status === "em_andamento") contagensStatus.em_andamento++;
    else if (r.status === "entregue") contagensStatus.entregue++;
    else contagensStatus.cancelada++;

    const casaStatus =
      !status ||
      (status === "cancelada" ? r.status === "cancelada" || r.status === "parcialmente_cancelada" : r.status === status);
    if (casaStatus) totalPessoas += r.quantidade_pessoas;
  }

  return {
    modo,
    tipoAtivo,
    itens: itens ?? [],
    total: count ?? 0,
    totalPessoas,
    pagina,
    porPagina,
    contagensStatus,
    contagensTipos,
    usuarios: usuariosRes.data ?? [],
    diasAlerta: Number(confRes.data?.valor ?? 5) || 5,
    exercicio: sessao.exercicio,
    detalheInicial: detalheRes.data ?? null,
    eventoInicial: eventoRes.data ?? null,
    abrirNovo,
    dataInicial,
    filtros: { q, mes, status, evento, pessoa, sei, responsavel, de, ate, ordem },
  };
}
