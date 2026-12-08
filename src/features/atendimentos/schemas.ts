import { z } from "zod";
import { hojeISO } from "@/lib/datas";

export const atendimentoSchema = z
  .object({
    id: z.string().uuid().optional(),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
    publico: z.enum(["interno", "externo"]),
    quantidade: z.number().int().min(1, "A quantidade mínima é 1.").max(10000),
    canal: z.enum(["presencial", "telefone", "email", "sei", "whatsapp", "outro"]).default("presencial"),
    assunto: z.string().trim().max(300).optional().nullable(),
    pessoa_id: z.string().uuid().nullable().optional(),
    solicitacao_id: z.string().uuid().nullable().optional(),
    observacoes: z.string().trim().max(2000).optional().nullable(),
  })
  .refine((d) => d.data <= hojeISO(), {
    message: "Não é permitido lançar atendimentos em datas futuras.",
    path: ["data"],
  });

export type AtendimentoInput = z.infer<typeof atendimentoSchema>;
