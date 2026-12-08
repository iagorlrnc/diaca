"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type EstadoForm = { erro?: string; mensagem?: string };

const credenciais = z.object({
  email: z.string().trim().email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha."),
  voltar: z.string().optional(),
});

export async function entrar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const dados = credenciais.safeParse({
    email: form.get("email"),
    senha: form.get("senha"),
    voltar: form.get("voltar") || undefined,
  });
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) return { erro: "E-mail ou senha incorretos, ou acesso ainda não liberado." };
  const destino = dados.data.voltar?.startsWith("/") && !dados.data.voltar.startsWith("//") ? dados.data.voltar : "/painel";
  redirect(destino);
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

async function urlSite() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

export async function solicitarRecuperacao(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const email = z.string().trim().email().safeParse(form.get("email"));
  if (!email.success) return { erro: "Informe um e-mail válido." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${await urlSite()}/auth/confirm?next=/redefinir-senha`,
  });
  // Mesma resposta exista ou não a conta (não revela quais e-mails estão cadastrados)
  return { mensagem: "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha." };
}

const novaSenha = z
  .object({
    senha: z.string().min(10, "A senha precisa ter pelo menos 10 caracteres."),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, { message: "As senhas não conferem.", path: ["confirmacao"] });

export async function redefinirSenha(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const dados = novaSenha.safeParse({ senha: form.get("senha"), confirmacao: form.get("confirmacao") });
  if (!dados.success) return { erro: dados.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  if (error) return { erro: "Não foi possível alterar a senha. O link pode ter expirado; solicite outro." };
  redirect("/painel");
}

export async function alterarPropriaSenha(form: FormData): Promise<{ ok: true } | { ok: false; erro: string }> {
  const dados = novaSenha.safeParse({ senha: form.get("senha"), confirmacao: form.get("confirmacao") });
  if (!dados.success) return { ok: false, erro: dados.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  if (error) return { ok: false, erro: "Não foi possível alterar a senha." };
  return { ok: true };
}
