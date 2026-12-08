import { z } from "zod";
import { REGEX_SEI } from "@/lib/sei";

export const tipoRegistroEnum = z.enum([
  "informacao_academica",
  "registro_documentacao",
  "registro_atividade_educacional",
  "analise_documentacao",
]);

export const statusEditavelEnum = z.enum(["pendente", "em_andamento", "entregue"]);

export const solicitacaoSchema = z
  .object({
    id: z.string().uuid().optional(),
    data_registro: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de registro."),
    tipo: tipoRegistroEnum,
    processo_sei: z.string().trim().regex(REGEX_SEI, "SEI inválido. Use o formato 00.000000-0."),
    evento_id: z.string().uuid().nullable().optional(),
    descricao: z.string().trim().min(3, "Informe a descrição.").max(2000),
    participante_ids: z.array(z.string().uuid()).default([]),
    status: z.enum(["pendente", "em_andamento", "entregue", "parcialmente_cancelada", "cancelada"]).default("pendente"),
    data_entrega: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de entrega inválida.")
      .or(z.literal(""))
      .optional()
      .nullable(),
    responsavel_id: z.string().uuid().nullable().optional(),
    observacoes: z.string().trim().max(2000).optional().nullable(),
  })
  .refine(
    (d) => d.tipo !== "informacao_academica" || d.participante_ids.length > 0,
    { message: "Selecione ao menos um participante para Informação Acadêmica.", path: ["participante_ids"] },
  )
  .refine(
    (d) => !d.data_entrega || d.data_entrega >= d.data_registro,
    { message: "A data de entrega não pode ser anterior à data de registro.", path: ["data_entrega"] },
  );

export type SolicitacaoInput = z.infer<typeof solicitacaoSchema>;

export const loteSchema = z.object({
  evento_id: z.string().uuid("Selecione o evento."),
  data_registro: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de registro."),
  tipo: tipoRegistroEnum.default("informacao_academica"),
  status: statusEditavelEnum.default("pendente"),
  responsavel_id: z.string().uuid().nullable().optional(),
  descricao: z.string().trim().min(3, "Informe a descrição padrão.").max(2000),
  linhas: z
    .array(
      z.object({
        sei: z.string().trim().min(1),
        pessoas: z.string().trim().min(1),
      }),
    )
    .min(1, "Inclua ao menos uma linha para lançar.")
    .max(200, "Máximo de 200 linhas por lote."),
});

export const gradeLinhaSchema = z.object({
  id: z.string().uuid().optional(),
  data_registro: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (aaaa-mm-dd)."),
  tipo: tipoRegistroEnum.default("informacao_academica"),
  processo_sei: z.string().trim().regex(REGEX_SEI, "SEI inválido (00.000000-0)."),
  nomes: z.string().trim().max(1500).default(""),
  descricao: z.string().trim().min(3, "Informe a descrição.").max(2000),
  status: statusEditavelEnum.default("pendente"),
  observacoes: z.string().trim().max(2000).optional().nullable(),
});
