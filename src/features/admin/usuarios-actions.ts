"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { ErroValidacao, validar } from "@/lib/acao";
import { createAdminClient } from "@/lib/supabase/admin";
import { executar, ok } from "@/features/comum/servidor";

const papelEnum = z.enum(["admin", "gestor", "atendente", "leitor"]);

async function urlSite() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

export async function convidarUsuario(entrada: unknown) {
  return executar<string>(
    "usuarios",
    "convidarUsuario",
    async () => {
      const d = validar(
        z.object({
          nome: z.string().trim().min(3, "Informe o nome do usuário.").max(160),
          email: z.string().trim().email("Informe um e-mail válido."),
          papel: papelEnum.default("leitor"),
        }),
        entrada,
      );

      const admin = createAdminClient();
      const { data, error } = await admin.auth.admin.inviteUserByEmail(d.email, {
        data: { nome: d.nome },
        redirectTo: `${await urlSite()}/auth/confirm?next=/redefinir-senha`,
      });
      if (error || !data?.user) {
        throw new ErroValidacao(error?.message || "Não foi possível enviar o convite.");
      }

      // O trigger cria o profile como leitor; atualiza com o papel escolhido pelo admin
      ok(await admin.from("profiles").update({ nome: d.nome, papel: d.papel }).eq("id", data.user.id));
      return data.user.id;
    },
    ["/admin/usuarios"],
  );
}

export async function atualizarUsuario(entrada: unknown) {
  return executar<null>(
    "usuarios",
    "atualizarUsuario",
    async ({ supabase, sessao }) => {
      const d = validar(
        z.object({
          id: z.string().uuid(),
          nome: z.string().trim().min(3, "Informe o nome.").max(160),
          papel: papelEnum,
          ativo: z.boolean(),
        }),
        entrada,
      );

      // Evita ficar sem nenhum administrador ativo no sistema
      if (d.id === sessao.id && (!d.ativo || d.papel !== "admin")) {
        const { count } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("papel", "admin")
          .eq("ativo", true)
          .neq("id", d.id);
        if ((count ?? 0) === 0) {
          throw new ErroValidacao("Não é possível remover o único administrador ativo do sistema.");
        }
      }

      ok(await supabase.from("profiles").update({ nome: d.nome, papel: d.papel, ativo: d.ativo }).eq("id", d.id));
      return null;
    },
    ["/admin/usuarios"],
  );
}
