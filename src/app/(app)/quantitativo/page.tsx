import { obterSessao } from "@/features/sessao/sessao";
import { limitesMes } from "@/lib/datas";
import { createClient } from "@/lib/supabase/server";
import { QuantitativoView } from "@/features/quantitativo/quantitativo-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaQuantitativo({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();

  const mes = str(sp.mes);
  const aba = str(sp.aba) || "mes";
  const mesNum = mes && Number(mes) >= 1 && Number(mes) <= 12 ? Number(mes) : null;
  const intervalo = mesNum ? limitesMes(sessao.exercicio, mesNum) : { inicio: `${sessao.exercicio}-01-01`, fim: `${sessao.exercicio}-12-31` };

  let partQ = supabase.from("vw_participacoes").select("*").eq("ano", sessao.exercicio);
  if (mesNum) partQ = partQ.eq("mes", mesNum);

  const [consRes, partRes, ateRes, eventosRes] = await Promise.all([
    supabase.from("vw_consolidacao_mensal").select("*").eq("ano", sessao.exercicio).order("mes"),
    partQ.limit(5000),
    supabase
      .from("atendimentos")
      .select("data, publico, quantidade, consolidado")
      .is("deleted_at", null)
      .gte("data", intervalo.inicio)
      .lte("data", intervalo.fim)
      .order("data"),
    supabase.from("vw_eventos_resumo").select("*").order("pessoas_total", { ascending: false }).limit(500),
  ]);

  return (
    <QuantitativoView
      exercicio={sessao.exercicio}
      mesSelecionado={mesNum}
      abaInicial={aba}
      consolidacao={consRes.data ?? []}
      participacoes={partRes.data ?? []}
      atendimentos={ateRes.data ?? []}
      eventos={eventosRes.data ?? []}
    />
  );
}
