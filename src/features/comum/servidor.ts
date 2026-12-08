import "server-only";
import { revalidatePath } from "next/cache";
import { falha, sucesso, type Resultado } from "@/lib/acao";
import type { Acao } from "@/lib/permissoes";
import { createClient } from "@/lib/supabase/server";
import { exigirPermissao, type Sessao } from "@/features/sessao/sessao";

export type ContextoAcao = { supabase: Awaited<ReturnType<typeof createClient>>; sessao: Sessao };

/**
 * Executa uma Server Action com checagem de papel, tradução de erros e revalidação.
 * Use dentro de arquivos "use server":
 *
 *   export async function salvarX(dados: unknown) {
 *     return executar("escrever", "salvarX", async ({ supabase }) => { ... return id; }, ["/x"]);
 *   }
 */
export async function executar<T>(
  acao: Acao,
  contexto: string,
  fn: (ctx: ContextoAcao) => Promise<T>,
  revalidar: string[] = [],
  mensagem?: string,
): Promise<Resultado<T>> {
  try {
    const sessao = await exigirPermissao(acao);
    const supabase = await createClient();
    const dados = await fn({ supabase, sessao });
    for (const caminho of revalidar) revalidatePath(caminho);
    return sucesso(dados, mensagem);
  } catch (e) {
    return falha(e, contexto);
  }
}

/** Lança o erro do Supabase (se houver) para ser traduzido por `falha`. */
export function ok<T>(r: { data: T; error: unknown }): NonNullable<T> {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
}
