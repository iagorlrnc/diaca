import { exigirPagina } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import { ConfiguracoesView } from "@/features/admin/configuracoes-view";

export default async function PaginaAdminConfiguracoes() {
  const sessao = await exigirPagina("configuracoes");
  const supabase = await createClient();

  const [confRes, motivosRes, feriadosRes] = await Promise.all([
    supabase.from("configuracoes").select("chave, valor"),
    supabase.from("motivos_cancelamento").select("*").order("id"),
    supabase
      .from("agenda_itens")
      .select("id, data_inicio, titulo, local")
      .eq("tipo", "feriado")
      .gte("data_inicio", `${sessao.exercicio}-01-01`)
      .lte("data_inicio", `${sessao.exercicio}-12-31`)
      .order("data_inicio"),
  ]);

  const mapa = Object.fromEntries((confRes.data ?? []).map((c) => [c.chave, c.valor]));

  return (
    <ConfiguracoesView
      exercicio={sessao.exercicio}
      gerais={{
        orgao_nome: String(mapa.orgao_nome ?? "Tribunal de Contas"),
        exercicio_atual: Number(mapa.exercicio_atual ?? 2026) || 2026,
        dias_alerta_pendencia: Number(mapa.dias_alerta_pendencia ?? 5) || 5,
        semana_comeca_em: String(mapa.semana_comeca_em ?? "domingo") === "segunda" ? "segunda" : "domingo",
        gerar_prazo_automatico: Boolean(mapa.gerar_prazo_automatico),
        dias_antecedencia_prazo: Number(mapa.dias_antecedencia_prazo ?? 10) || 10,
      }}
      motivos={motivosRes.data ?? []}
      feriados={feriadosRes.data ?? []}
    />
  );
}
