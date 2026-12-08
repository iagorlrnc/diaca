export function supabaseUrl(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!v) throw new Error("Variável NEXT_PUBLIC_SUPABASE_URL não configurada. Veja o .env.example.");
  return v;
}
export function supabaseAnonKey(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!v) throw new Error("Variável NEXT_PUBLIC_SUPABASE_ANON_KEY não configurada. Veja o .env.example.");
  return v;
}
export const supabaseConfigurado = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
