import { startOfWeek } from "date-fns";
import { lerPaginacao } from "@/components/comum/paginacao";
import { obterSessao } from "@/features/sessao/sessao";
import { dataLocal, hojeISO, limitesMes, paraISO } from "@/lib/datas";
import { createClient } from "@/lib/supabase/server";
import type { CanalAtendimento, PublicoAtendimento } from "@/lib/supabase/database.types";
import { AtendimentosView } from "@/features/atendimentos/atendimentos-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaAtendimentos({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();
  const { pagina, porPagina, de: rangeDe, ate: rangeAte } = lerPaginacao(sp);

  const mes = str(sp.mes);
  const publico = str(sp.publico) as PublicoAtendimento | "";
  const canal = str(sp.canal) as CanalAtendimento | "";
  const de = str(sp.de);
  const ate = str(sp.ate);
  const abrirNovo = str(sp.novo) === "1";

  const hoje = hojeISO();
  const inicioSemana = paraISO(startOfWeek(dataLocal(hoje), { weekStartsOn: 0 }));
  const [anoHoje, mesHoje] = hoje.split("-").map(Number);
  const { inicio: inicioMesHoje, fim: fimMesHoje } = limitesMes(anoHoje, mesHoje);

  const intervaloMes = mes && Number(mes) >= 1 && Number(mes) <= 12 ? limitesMes(sessao.exercicio, Number(mes)) : null;
  const inicioPeriodo = de || intervaloMes?.inicio || `${sessao.exercicio}-01-01`;
  const fimPeriodo = ate || intervaloMes?.fim || `${sessao.exercicio}-12-31`;

  let listaQ = supabase
    .from("atendimentos")
    .select("*", { count: "exact" })
    .is("deleted_at", null)
    .gte("data", inicioPeriodo)
    .lte("data", fimPeriodo);

  let resumoPeriodoQ = supabase
    .from("atendimentos")
    .select("data, publico, quantidade, consolidado")
    .is("deleted_at", null)
    .gte("data", inicioPeriodo)
    .lte("data", fimPeriodo);

  if (publico) {
    listaQ = listaQ.eq("publico", publico);
    resumoPeriodoQ = resumoPeriodoQ.eq("publico", publico);
  }
  if (canal) {
    listaQ = listaQ.eq("canal", canal);
    resumoPeriodoQ = resumoPeriodoQ.eq("canal", canal);
  }

  const [{ data: itens, count }, periodoRes, hojeRes, semanaRes, mesAtualRes, consolidadosAnoRes] = await Promise.all([
    listaQ.order("data", { ascending: false }).order("created_at", { ascending: false }).range(rangeDe, rangeAte),
    resumoPeriodoQ,
    supabase.from("atendimentos").select("publico, quantidade, canal, assunto, pessoa_id, solicitacao_id, consolidado").is("deleted_at", null).eq("data", hoje),
    supabase.from("atendimentos").select("publico, quantidade").is("deleted_at", null).gte("data", inicioSemana).lte("data", hoje),
    supabase
      .from("atendimentos")
      .select("publico, quantidade")
      .is("deleted_at", null)
      .gte("data", inicioMesHoje)
      .lte("data", fimMesHoje),
    supabase
      .from("atendimentos")
      .select("data")
      .is("deleted_at", null)
      .eq("consolidado", true)
      .gte("data", `${sessao.exercicio}-01-01`)
      .lte("data", `${sessao.exercicio}-12-31`),
  ]);

  // Contador rápido mostra o lançamento agregado do dia (presencial, sem assunto/vínculo) e o total do dia
  let rapidoInterno = 0;
  let rapidoExterno = 0;
  let totalHojeInterno = 0;
  let totalHojeExterno = 0;
  for (const r of hojeRes.data ?? []) {
    if (r.publico === "interno") totalHojeInterno += r.quantidade;
    else totalHojeExterno += r.quantidade;
    if (r.canal === "presencial" && !r.assunto && !r.pessoa_id && !r.solicitacao_id && !r.consolidado) {
      if (r.publico === "interno") rapidoInterno += r.quantidade;
      else rapidoExterno += r.quantidade;
    }
  }

  const somar = (arr: { publico: PublicoAtendimento; quantidade: number }[] | null) =>
    (arr ?? []).reduce(
      (acc, r) => {
        if (r.publico === "interno") acc.interno += r.quantidade;
        else acc.externo += r.quantidade;
        return acc;
      },
      { interno: 0, externo: 0 },
    );

  const subPeriodo = somar(periodoRes.data);
  const subSemana = somar(semanaRes.data);
  const subMesAtual = somar(mesAtualRes.data);
  const mesesConsolidados = Array.from(new Set((consolidadosAnoRes.data ?? []).map((r) => r.data.slice(0, 7))));

  return (
    <AtendimentosView
      itens={itens ?? []}
      total={count ?? 0}
      pagina={pagina}
      porPagina={porPagina}
      exercicio={sessao.exercicio}
      hoje={hoje}
      contadorRapido={{
        interno: rapidoInterno,
        externo: rapidoExterno,
        totalHojeInterno,
        totalHojeExterno,
      }}
      subtotais={{
        semana: subSemana,
        mesAtual: subMesAtual,
        periodo: subPeriodo,
      }}
      mesesConsolidados={mesesConsolidados}
      abrirNovo={abrirNovo}
      filtros={{ mes, publico, canal, de, ate }}
    />
  );
}
