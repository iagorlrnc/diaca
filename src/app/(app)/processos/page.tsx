import { obterSessao } from "@/features/sessao/sessao";
import { normalizarSei } from "@/lib/sei";
import { createClient } from "@/lib/supabase/server";
import { ProcessosView } from "@/features/processos/processos-view";

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaProcessos({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sessao = await obterSessao();
  const supabase = await createClient();

  const seiBruto = str(sp.sei).trim();
  const sei = normalizarSei(seiBruto) ?? seiBruto;

  // Lista rápida de processos recentes ou duplicados quando não há SEI escolhido
  const [recentesRes, dupRes] = await Promise.all([
    supabase
      .from("vw_solicitacoes_resumo")
      .select("id, processo_sei, data_registro, tipo, descricao, evento_nome, status, quantidade_pessoas")
      .eq("ano", sessao.exercicio)
      .order("data_registro", { ascending: false })
      .limit(20),
    supabase.from("vw_sei_duplicados").select("*").limit(20),
  ]);

  if (!sei) {
    return (
      <ProcessosView
        sei=""
        recentes={recentesRes.data ?? []}
        duplicados={dupRes.data ?? []}
        detalhe={null}
      />
    );
  }

  const [solRes, cancRes, usuariosRes] = await Promise.all([
    supabase
      .from("vw_solicitacoes_resumo")
      .select("*")
      .eq("processo_sei", sei)
      .order("data_registro", { ascending: true }),
    supabase
      .from("vw_cancelamentos_resumo")
      .select("*")
      .eq("processo_sei", sei)
      .order("data_cancelamento", { ascending: true }),
    supabase.rpc("listar_usuarios"),
  ]);

  const sols = solRes.data ?? [];
  const cancs = cancRes.data ?? [];
  const solIds = sols.map((s) => s.id);
  const cancIds = cancs.map((c) => c.id);

  const [histRes, anexosSolRes, anexosCancRes, ateRes] = await Promise.all([
    solIds.length > 0
      ? supabase
          .from("solicitacao_historico")
          .select("*")
          .in("solicitacao_id", solIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    solIds.length > 0
      ? supabase.from("anexos").select("*").eq("entidade", "solicitacao").in("entidade_id", solIds)
      : Promise.resolve({ data: [] }),
    cancIds.length > 0
      ? supabase.from("anexos").select("*").eq("entidade", "cancelamento").in("entidade_id", cancIds)
      : Promise.resolve({ data: [] }),
    solIds.length > 0
      ? supabase.from("atendimentos").select("*").is("deleted_at", null).in("solicitacao_id", solIds)
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <ProcessosView
      sei={sei}
      recentes={recentesRes.data ?? []}
      duplicados={dupRes.data ?? []}
      detalhe={{
        solicitacoes: sols,
        cancelamentos: cancs,
        historico: histRes.data ?? [],
        anexos: [...(anexosSolRes.data ?? []), ...(anexosCancRes.data ?? [])],
        atendimentos: ateRes.data ?? [],
        usuarios: usuariosRes.data ?? [],
      }}
    />
  );
}
