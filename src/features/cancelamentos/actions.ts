"use server";
import { z } from "zod";
import { ErroValidacao, validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import { cancelamentoSchema } from "./schemas";

const ROTAS = ["/cancelamentos", "/solicitacoes", "/registros", "/painel", "/consolidacao", "/calendario", "/eventos", "/pessoas", "/quantitativo"];

export async function registrarCancelamento(entrada: unknown) {
  return executar<string>(
    "escrever",
    "registrarCancelamento",
    async ({ supabase }) => {
      const d = validar(cancelamentoSchema, entrada);
      const sol = ok(
        await supabase
          .from("solicitacoes")
          .select("id, processo_sei, data_registro, quantidade_pessoas")
          .eq("id", d.solicitacao_id)
          .is("deleted_at", null)
          .single(),
      );

      if (d.data_cancelamento < sol.data_registro) {
        throw new ErroValidacao("A data do cancelamento não pode ser anterior à data de registro da solicitação.");
      }

      const { data: mot } = await supabase
        .from("motivos_cancelamento")
        .select("nome")
        .eq("id", d.motivo_id)
        .maybeSingle();
      if (mot?.nome.toLowerCase() === "outro" && (!d.motivo_detalhe || d.motivo_detalhe.length < 3)) {
        throw new ErroValidacao('Informe o detalhe quando o motivo for "Outro".');
      }

      // Anti-duplicidade: avisa se o SEI já possui cancelamento ativo
      if (!d.confirmar_duplicado) {
        const { count } = await supabase
          .from("cancelamentos")
          .select("id", { count: "exact", head: true })
          .eq("processo_sei", sol.processo_sei)
          .is("deleted_at", null)
          .is("desfeito_em", null);
        if ((count ?? 0) > 0) {
          throw new ErroValidacao(
            `O processo SEI ${sol.processo_sei} já possui cancelamento ativo. Confirme a caixa de verificação para prosseguir.`,
          );
        }
      }

      const partIds = d.participante_ids && d.participante_ids.length > 0 ? d.participante_ids : null;
      return ok(
        await supabase.rpc("registrar_cancelamento", {
          p_solicitacao_id: d.solicitacao_id,
          p_data: d.data_cancelamento,
          p_participantes: partIds,
          p_motivo_id: d.motivo_id,
          p_detalhe: d.motivo_detalhe || null,
          p_solicitado_por: d.solicitado_por || null,
          p_observacoes: d.observacoes || null,
          p_quantidade: partIds ? partIds.length : d.quantidade ?? Math.max(sol.quantidade_pessoas, 1),
        }),
      );
    },
    ROTAS,
  );
}

export async function desfazerCancelamento(id: string) {
  return executar<null>(
    "desfazer_cancelamento",
    "desfazerCancelamento",
    async ({ supabase }) => {
      const cid = validar(z.string().uuid(), id);
      ok(await supabase.rpc("desfazer_cancelamento", { p_id: cid }));
      return null;
    },
    ROTAS,
  );
}

export async function excluirCancelamentoLogico(id: string, motivo: string) {
  return executar<null>(
    "excluir_logico",
    "excluirCancelamentoLogico",
    async ({ supabase }) => {
      const cid = validar(z.string().uuid(), id);
      const mot = validar(z.string().trim().min(3, "Informe o motivo da exclusão."), motivo);
      ok(await supabase.rpc("excluir_logico", { p_tabela: "cancelamentos", p_id: cid, p_motivo: mot }));
      return null;
    },
    ROTAS,
  );
}
