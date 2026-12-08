"use server";
import { z } from "zod";
import { ErroValidacao, validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import type { Evento } from "@/lib/supabase/database.types";
import { cancelarEventoSchema, eventoSchema } from "./schemas";

const ROTAS = ["/eventos", "/calendario", "/solicitacoes", "/quantitativo", "/painel"];

export type ConflitoResumo = {
  pessoa_nome: string;
  evento_nome: string;
  evento_inicio: string;
  evento_fim: string;
};

export async function salvarEvento(entrada: unknown) {
  return executar<{ evento: Evento; conflitos: ConflitoResumo[] }>(
    "escrever",
    "salvarEvento",
    async ({ supabase, sessao }) => {
      const d = validar(eventoSchema, entrada);
      const registro = {
        nome: d.nome,
        tipo: d.tipo,
        modalidade: d.modalidade,
        organizador: d.organizador || null,
        cidade: d.cidade || null,
        uf: d.uf || null,
        pais: d.pais || "Brasil",
        data_inicio: d.data_inicio || null,
        data_fim: d.data_fim || d.data_inicio || null,
        sem_custo: d.sem_custo,
        vagas: d.vagas,
        link: d.link || null,
        descricao: d.descricao || null,
      };

      const evento = d.id
        ? ok(await supabase.from("eventos").update(registro).eq("id", d.id).select("*").single())
        : ok(
            await supabase
              .from("eventos")
              .insert({ ...registro, created_by: sessao.id })
              .select("*")
              .single(),
          );

      // Verifica conflitos de agenda dos participantes já inscritos no evento (aviso não bloqueante)
      let conflitos: ConflitoResumo[] = [];
      if (d.id && evento.data_inicio) {
        const { data: part } = await supabase
          .from("vw_participacoes")
          .select("pessoa_id")
          .eq("evento_id", evento.id)
          .eq("situacao", "ativo");
        const ids = Array.from(new Set((part ?? []).map((p) => p.pessoa_id)));
        if (ids.length > 0) {
          const { data: conf } = await supabase.rpc("conflitos_pessoas", {
            p_pessoas: ids,
            p_inicio: evento.data_inicio,
            p_fim: evento.data_fim ?? evento.data_inicio,
            p_ignorar_evento: evento.id,
          });
          conflitos = (conf ?? []).map((c) => ({
            pessoa_nome: c.pessoa_nome,
            evento_nome: c.evento_nome,
            evento_inicio: c.evento_inicio,
            evento_fim: c.evento_fim,
          }));
        }
      }

      return { evento, conflitos };
    },
    ROTAS,
  );
}

export async function fundirEventos(manterId: string, removerId: string) {
  return executar<null>(
    "fundir_cadastros",
    "fundirEventos",
    async ({ supabase }) => {
      const dados = validar(
        z.object({ manter: z.string().uuid(), remover: z.string().uuid() }),
        { manter: manterId, remover: removerId },
      );
      ok(await supabase.rpc("fundir_eventos", { p_manter: dados.manter, p_remover: dados.remover }));
      return null;
    },
    ROTAS,
  );
}

export async function cancelarEventoInteiro(entrada: unknown) {
  return executar<number>(
    "escrever",
    "cancelarEventoInteiro",
    async ({ supabase }) => {
      const d = validar(cancelarEventoSchema, entrada);
      const { data: mot } = await supabase.from("motivos_cancelamento").select("nome").eq("id", d.motivo_id).maybeSingle();
      if (mot?.nome.toLowerCase() === "outro" && (!d.motivo_detalhe || d.motivo_detalhe.length < 3)) {
        throw new ErroValidacao('Descreva o detalhe quando o motivo for "Outro".');
      }
      return ok(
        await supabase.rpc("cancelar_evento", {
          p_evento_id: d.evento_id,
          p_data: d.data,
          p_motivo_id: d.motivo_id,
          p_detalhe: d.motivo_detalhe || null,
          p_solicitado_por: d.solicitado_por || null,
          p_observacoes: d.observacoes || null,
        }),
      );
    },
    [...ROTAS, "/cancelamentos", "/consolidacao"],
  );
}

export async function reativarEvento(id: string) {
  return executar<null>(
    "excluir_logico",
    "reativarEvento",
    async ({ supabase }) => {
      const eid = validar(z.string().uuid(), id);
      ok(await supabase.from("eventos").update({ cancelado: false }).eq("id", eid));
      return null;
    },
    ROTAS,
  );
}

export async function excluirEventoDefinitivo(id: string) {
  return executar<null>(
    "exclusao_definitiva",
    "excluirEventoDefinitivo",
    async ({ supabase }) => {
      const eid = validar(z.string().uuid(), id);
      ok(await supabase.rpc("excluir_cadastro", { p_tabela: "eventos", p_id: eid }));
      return null;
    },
    ROTAS,
  );
}
