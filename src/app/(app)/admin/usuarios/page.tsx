import { exigirPagina } from "@/features/sessao/sessao";
import { createClient } from "@/lib/supabase/server";
import { UsuariosView } from "@/features/admin/usuarios-view";

export default async function PaginaAdminUsuarios() {
  const sessao = await exigirPagina("usuarios");
  const supabase = await createClient();

  const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: true });

  return <UsuariosView usuarios={data ?? []} usuarioAtualId={sessao.id} />;
}
