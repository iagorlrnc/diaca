import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { pode, type Acao } from "@/lib/permissoes";
import type { AppRole } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type Sessao = {
  id: string;
  nome: string;
  email: string;
  papel: AppRole;
  exercicio: number;
};

/** Usuário logado com perfil ativo; desloga e redireciona quem estiver inativo. */
export const obterSessao = cache(async (): Promise<Sessao> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");
  const { data: perfil } = await supabase.from("profiles").select("id, nome, email, papel, ativo").eq("id", id).maybeSingle();
  if (!perfil || !perfil.ativo) {
    await supabase.auth.signOut();
    redirect("/login?erro=inativo");
  }
  const loja = await cookies();
  const cookieAno = Number(loja.get("exercicio")?.value);
  let exercicio = Number.isInteger(cookieAno) && cookieAno > 2000 ? cookieAno : 0;
  if (!exercicio) {
    const { data: conf } = await supabase.from("configuracoes").select("valor").eq("chave", "exercicio_atual").maybeSingle();
    exercicio = Number(conf?.valor) || new Date().getFullYear();
  }
  return { id: perfil.id, nome: perfil.nome, email: perfil.email, papel: perfil.papel, exercicio };
});

/** Para Server Actions: exige o papel; devolve a sessão ou lança erro amigável. */
export async function exigirPermissao(acao: Acao): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!pode(sessao.papel, acao)) throw new ErroPermissao();
  return sessao;
}

export class ErroPermissao extends Error {
  code = "42501";
  constructor() {
    super("Você não tem permissão para esta ação.");
  }
}

/** Para páginas restritas: redireciona ao painel quando o papel não pode acessar. */
export async function exigirPagina(acao: Acao): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!pode(sessao.papel, acao)) redirect("/painel?erro=permissao");
  return sessao;
}
