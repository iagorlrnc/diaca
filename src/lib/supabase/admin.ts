import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabaseUrl } from "./env";

/**
 * Cliente com a service role: ignora a RLS. Use SOMENTE em Server Actions que já checaram
 * o papel do usuário (convites de usuários) e em scripts. Nunca importe em componentes do cliente.
 */
export function createAdminClient() {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) throw new Error("SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.");
  return createSupabaseClient<Database>(supabaseUrl(), chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
