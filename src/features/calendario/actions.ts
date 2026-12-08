"use server";
import { addDays } from "date-fns";
import { z } from "zod";
import { validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import { dataLocal, diasEntre, paraISO } from "@/lib/datas";

const ROTAS = ["/calendario", "/eventos", "/painel"];

const agendaSchema = z
  .object({
    id: z.string().uuid().optional(),
    titulo: z.string().trim().min(2, "Informe o título.").max(250),
    tipo: z.enum(["prazo", "reuniao", "lembrete", "feriado", "atividade_educacional", "outro"]),
    data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de início inválida."),
    data_fim: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de término inválida.")
      .or(z.literal(""))
      .optional()
      .nullable(),
    dia_inteiro: z.boolean().default(true),
    hora_inicio: z.string().optional().nullable(),
    hora_fim: z.string().optional().nullable(),
    local: z.string().trim().max(200).optional().nullable(),
    descricao: z.string().trim().max(2000).optional().nullable(),
    evento_id: z.string().uuid().nullable().optional(),
    solicitacao_id: z.string().uuid().nullable().optional(),
  })
  .refine((d) => !d.data_fim || d.data_fim >= d.data_inicio, {
    message: "A data de término não pode ser anterior à data de início.",
    path: ["data_fim"],
  });

export async function salvarAgendaItem(entrada: unknown) {
  return executar<string>(
    "escrever",
    "salvarAgendaItem",
    async ({ supabase, sessao }) => {
      const d = validar(agendaSchema, entrada);
      const registro = {
        titulo: d.titulo,
        tipo: d.tipo,
        data_inicio: d.data_inicio,
        data_fim: d.data_fim || d.data_inicio,
        dia_inteiro: d.dia_inteiro,
        hora_inicio: d.dia_inteiro ? null : d.hora_inicio || null,
        hora_fim: d.dia_inteiro ? null : d.hora_fim || null,
        local: d.local || null,
        descricao: d.descricao || null,
        evento_id: d.evento_id ?? null,
        solicitacao_id: d.solicitacao_id ?? null,
      };
      if (d.id) {
        const u = ok(await supabase.from("agenda_itens").update(registro).eq("id", d.id).select("id").single());
        return u.id;
      }
      const c = ok(
        await supabase
          .from("agenda_itens")
          .insert({ ...registro, created_by: sessao.id })
          .select("id")
          .single(),
      );
      return c.id;
    },
    ROTAS,
  );
}

export async function excluirAgendaItem(id: string) {
  return executar<null>(
    "exclusao_definitiva",
    "excluirAgendaItem",
    async ({ supabase }) => {
      const aid = validar(z.string().uuid(), id);
      ok(await supabase.from("agenda_itens").delete().eq("id", aid));
      return null;
    },
    ROTAS,
  );
}

/** Arrastar e soltar: move evento ou item de agenda preservando a duração (grava auditoria via trigger). */
export async function moverItemCalendario(entrada: unknown) {
  return executar<{ novaInicio: string; novaFim: string }>(
    "escrever",
    "moverItemCalendario",
    async ({ supabase }) => {
      const d = validar(
        z.object({
          origem: z.enum(["evento", "agenda"]),
          id: z.string().uuid(),
          novaDataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        }),
        entrada,
      );

      const tabela = d.origem === "evento" ? "eventos" : "agenda_itens";
      const atual = ok(await supabase.from(tabela).select("data_inicio, data_fim").eq("id", d.id).single());
      const duracao =
        atual.data_inicio && atual.data_fim ? Math.max(0, diasEntre(atual.data_inicio, atual.data_fim)) : 0;
      const novaFim = paraISO(addDays(dataLocal(d.novaDataInicio), duracao));

      ok(await supabase.from(tabela).update({ data_inicio: d.novaDataInicio, data_fim: novaFim }).eq("id", d.id));
      return { novaInicio: d.novaDataInicio, novaFim };
    },
    ROTAS,
  );
}
