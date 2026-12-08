// Resultado padrão das Server Actions: mensagens em português, sem detalhes internos.
import type { z } from "zod";

export type Resultado<T = undefined> = { ok: true; dados: T; mensagem?: string } | { ok: false; erro: string };

export const sucesso = <T,>(dados: T, mensagem?: string): Resultado<T> => ({ ok: true, dados, mensagem });

/** Erro de validação com mensagem pronta para o usuário. */
export class ErroValidacao extends Error {
  code = "VALIDACAO";
}

/** Valida com zod e lança ErroValidacao com a primeira mensagem (em português). */
export function validar<S extends z.ZodType>(schema: S, dados: unknown): z.infer<S> {
  const r = schema.safeParse(dados);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new ErroValidacao(issue?.message ?? "Dados inválidos.");
  }
  return r.data;
}

/** Traduz erros do Postgres/Supabase para mensagens amigáveis e registra o detalhe no servidor. */
export function falha(erro: unknown, contexto: string): { ok: false; erro: string } {
  const e = erro as { message?: string; code?: string; details?: string } | null;
  const msg = e?.message ?? String(erro);
  if (e?.code === "VALIDACAO") return { ok: false, erro: msg };
  if (e?.code === "42501" || /row-level security|permission denied/i.test(msg)) {
    return { ok: false, erro: "Você não tem permissão para esta ação." };
  }
  if (e?.code === "23505") return { ok: false, erro: "Já existe um registro com estes dados." };
  if (e?.code === "23503") return { ok: false, erro: "O registro está vinculado a outros dados e não pode ser alterado assim." };
  if (e?.code === "23514") return { ok: false, erro: "Algum valor não atende às regras do cadastro. Confira os campos." };
  // Exceções levantadas pelas funções do banco já estão em português
  if (e?.code === "P0001" && msg) return { ok: false, erro: msg };
  console.error(`[${contexto}]`, erro);
  return { ok: false, erro: "Não foi possível concluir a operação. Tente novamente." };
}
