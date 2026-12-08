import { z } from "zod";
import { UFS } from "@/features/importacao/eventos";

const ufSet = new Set<string>(UFS);

export const eventoSchema = z
  .object({
    id: z.string().uuid().optional(),
    nome: z.string().trim().min(3, "Informe o nome do evento.").max(300),
    tipo: z.enum(["congresso", "seminario", "curso", "capacitacao", "encontro", "oficina", "forum", "outro"]),
    modalidade: z.enum(["presencial", "online", "hibrido"]),
    organizador: z.string().trim().max(200).optional().nullable(),
    cidade: z.string().trim().max(120).optional().nullable(),
    uf: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "" || ufSet.has(v), "Informe uma UF válida (ex.: TO, MG, DF).")
      .optional()
      .nullable(),
    pais: z.string().trim().min(2, "Informe o país.").max(80).default("Brasil"),
    data_inicio: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de início inválida.")
      .or(z.literal(""))
      .optional()
      .nullable(),
    data_fim: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de término inválida.")
      .or(z.literal(""))
      .optional()
      .nullable(),
    sem_custo: z.boolean().default(false),
    vagas: z
      .union([z.number().int().min(0, "Vagas deve ser 0 ou mais."), z.nan(), z.null()])
      .optional()
      .transform((v) => (typeof v === "number" && !Number.isNaN(v) ? v : null)),
    link: z
      .string()
      .trim()
      .url("Informe uma URL válida (iniciando com http:// ou https://).")
      .or(z.literal(""))
      .optional()
      .nullable(),
    descricao: z.string().trim().max(3000).optional().nullable(),
  })
  .refine(
    (d) => !d.data_inicio || !d.data_fim || d.data_fim >= d.data_inicio,
    { message: "A data de término não pode ser anterior à data de início.", path: ["data_fim"] },
  );

export type EventoInput = z.infer<typeof eventoSchema>;

export const cancelarEventoSchema = z.object({
  evento_id: z.string().uuid("Evento inválido."),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data do cancelamento."),
  motivo_id: z.number().int().positive("Escolha o motivo do cancelamento."),
  motivo_detalhe: z.string().trim().max(500).optional().nullable(),
  solicitado_por: z.string().trim().max(200).optional().nullable(),
  observacoes: z.string().trim().max(2000).optional().nullable(),
});
