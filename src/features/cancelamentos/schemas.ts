import { z } from "zod";

export const cancelamentoSchema = z.object({
  solicitacao_id: z.string().uuid("Selecione a solicitação."),
  data_cancelamento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data do cancelamento."),
  participante_ids: z.array(z.string().uuid()).optional().nullable(),
  quantidade: z.number().int().min(1).optional().nullable(),
  motivo_id: z.number().int().positive("Escolha o motivo do cancelamento."),
  motivo_detalhe: z.string().trim().max(500).optional().nullable(),
  solicitado_por: z.string().trim().max(200).optional().nullable(),
  observacoes: z.string().trim().max(2000).optional().nullable(),
  confirmar_duplicado: z.boolean().default(false),
});

export type CancelamentoInput = z.infer<typeof cancelamentoSchema>;
