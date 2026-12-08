"use server";
import { z } from "zod";
import { validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import type { Pessoa } from "@/lib/supabase/database.types";
import { pessoaSchema } from "./schemas";

const ROTAS = ["/pessoas", "/solicitacoes", "/eventos", "/quantitativo"];

export async function salvarPessoa(entrada: unknown) {
  return executar<Pessoa>(
    "escrever",
    "salvarPessoa",
    async ({ supabase, sessao }) => {
      const d = validar(pessoaSchema, entrada);
      const registro = {
        nome: d.nome,
        tipo: d.tipo,
        cargo: d.cargo || null,
        lotacao: d.lotacao || null,
        email: d.email || null,
        telefone: d.telefone || null,
        ativo: d.ativo,
        observacoes: d.observacoes || null,
      };
      if (d.id) {
        return ok(await supabase.from("pessoas").update(registro).eq("id", d.id).select("*").single());
      }
      return ok(
        await supabase
          .from("pessoas")
          .insert({ ...registro, created_by: sessao.id })
          .select("*")
          .single(),
      );
    },
    ROTAS,
  );
}

export async function alternarAtivoPessoa(id: string, ativo: boolean) {
  return executar<null>(
    "escrever",
    "alternarAtivoPessoa",
    async ({ supabase }) => {
      const pid = validar(z.string().uuid(), id);
      ok(await supabase.from("pessoas").update({ ativo }).eq("id", pid));
      return null;
    },
    ["/pessoas"],
  );
}

export async function fundirPessoas(manterId: string, removerId: string) {
  return executar<null>(
    "fundir_cadastros",
    "fundirPessoas",
    async ({ supabase }) => {
      const dados = validar(
        z.object({ manter: z.string().uuid(), remover: z.string().uuid() }),
        { manter: manterId, remover: removerId },
      );
      ok(await supabase.rpc("fundir_pessoas", { p_manter: dados.manter, p_remover: dados.remover }));
      return null;
    },
    ["/pessoas", "/solicitacoes", "/eventos", "/cancelamentos", "/quantitativo"],
  );
}

export async function excluirPessoaDefinitivo(id: string) {
  return executar<null>(
    "exclusao_definitiva",
    "excluirPessoaDefinitivo",
    async ({ supabase }) => {
      const pid = validar(z.string().uuid(), id);
      ok(await supabase.rpc("excluir_cadastro", { p_tabela: "pessoas", p_id: pid }));
      return null;
    },
    ["/pessoas"],
  );
}
