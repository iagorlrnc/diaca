import { obterSessao } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import { CalendarioView } from "@/features/calendario/calendario-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaCalendario({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();

  const [confRes, semDataRes] = await Promise.all([
    supabase.from("configuracoes").select("valor").eq("chave", "semana_comeca_em").maybeSingle(),
    supabase
      .from("vw_eventos_resumo")
      .select("id, nome, tipo, cidade, uf, pessoas_ativas, cancelado")
      .is("data_inicio", null)
      .order("nome")
      .limit(50),
  ]);

  const semanaComeca = String(confRes.data?.valor ?? "domingo").toLowerCase() === "segunda" ? 1 : 0;

  return (
    <CalendarioView
      exercicio={sessao.exercicio}
      semanaComeca={semanaComeca}
      eventosSemData={semDataRes.data ?? []}
      abrirNovoAgenda={str(sp.novo) === "agenda"}
      dataUrl={str(sp.data)}
    />
  );
}
