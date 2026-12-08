"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

let cliente: ReturnType<typeof createBrowserClient<Database>> | null = null;

/** Cliente do navegador (chave anon). A RLS protege os dados. */
export function createClient() {
  cliente ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  return cliente;
}
