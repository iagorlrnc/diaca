"use server";
import { z } from "zod";
import { validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import { hojeISO } from "@/lib/datas";
import { atendimentoSchema } from "./schemas";

const ROTAS = ["/atendimentos", "/quantitativo", "/painel", "/consolidacao"];

export async function ajustarContadorAtendimento(
  publico: "interno" | "externo",
  ajuste: { delta?: number; valor?: number },
) {
  return executar<number>(
    "escrever",
    "ajustarContadorAtendimento",
    async ({ supabase }) => {
      const pub = validar(z.enum(["interno", "externo"]), publico);
      return ok(
        await supabase.rpc("ajustar_contador_atendimento", {
          p_data: hojeISO(),
          p_publico: pub,
          p_delta: ajuste.delta ?? null,
          p_valor: ajuste.valor ?? null,
        }),
      );
    },
    ROTAS,
  );
}

export async function salvarAtendimento(entrada: unknown) {
  return executar<string>(
    "escrever",
    "salvarAtendimento",
    async ({ supabase, sessao }) => {
      const d = validar(atendimentoSchema, entrada);
      const registro = {
        data: d.data,
        publico: d.publico,
        quantidade: d.quantidade,
        canal: d.canal,
        assunto: d.assunto || null,
        pessoa_id: d.pessoa_id ?? null,
        solicitacao_id: d.solicitacao_id ?? null,
        observacoes: d.observacoes || null,
      };
      if (d.id) {
        const u = ok(await supabase.from("atendimentos").update(registro).eq("id", d.id).select("id").single());
        return u.id;
      }
      const c = ok(
        await supabase
          .from("atendimentos")
          .insert({ ...registro, consolidado: false, created_by: sessao.id })
          .select("id")
          .single(),
      );
      return c.id;
    },
    ROTAS,
  );
}

export async function excluirAtendimentoLogico(id: string, motivo = "Removido na tela de atendimentos") {
  return executar<null>(
    "escrever",
    "excluirAtendimentoLogico",
    async ({ supabase }) => {
      const aid = validar(z.string().uuid(), id);
      const mot = validar(z.string().trim().min(3), motivo);
      ok(await supabase.rpc("excluir_logico", { p_tabela: "atendimentos", p_id: aid, p_motivo: mot }));
      return null;
    },
    ROTAS,
  );
}
