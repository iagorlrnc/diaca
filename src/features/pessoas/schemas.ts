import { z } from "zod";

export const pessoaSchema = z.object({
  id: z.string().uuid().optional(),
  nome: z.string().trim().min(3, "Informe o nome completo (mínimo 3 caracteres).").max(200),
  tipo: z.enum(["conselheiro", "procurador_contas", "servidor", "estagiario", "externo", "outro"]),
  cargo: z.string().trim().max(160).optional().nullable(),
  lotacao: z.string().trim().max(160).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido.")
    .or(z.literal(""))
    .optional()
    .nullable(),
  telefone: z.string().trim().max(40).optional().nullable(),
  ativo: z.boolean().default(true),
  observacoes: z.string().trim().max(2000).optional().nullable(),
});

export type PessoaInput = z.infer<typeof pessoaSchema>;
