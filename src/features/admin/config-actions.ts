"use server";
import { z } from "zod";
import { validar } from "@/lib/acao";
import { feriadosNacionaisETocantins } from "@/lib/feriados";
import { executar, ok } from "@/features/comum/servidor";

const ROTAS = ["/admin/configuracoes", "/calendario", "/painel", "/solicitacoes"];

export async function salvarConfiguracoesGerais(entrada: unknown) {
  return executar<null>(
    "configuracoes",
    "salvarConfiguracoesGerais",
    async ({ supabase }) => {
      const d = validar(
        z.object({
          orgao_nome: z.string().trim().min(2, "Informe o nome do órgão.").max(200),
          exercicio_atual: z.number().int().min(2020).max(2100),
          dias_alerta_pendencia: z.number().int().min(1).max(180),
          semana_comeca_em: z.enum(["domingo", "segunda"]),
          gerar_prazo_automatico: z.boolean(),
          dias_antecedencia_prazo: z.number().int().min(1).max(90),
        }),
        entrada,
      );

      const pares: { chave: string; valor: string | number | boolean }[] = [
        { chave: "orgao_nome", valor: d.orgao_nome },
        { chave: "exercicio_atual", valor: d.exercicio_atual },
        { chave: "dias_alerta_pendencia", valor: d.dias_alerta_pendencia },
        { chave: "semana_comeca_em", valor: d.semana_comeca_em },
        { chave: "gerar_prazo_automatico", valor: d.gerar_prazo_automatico },
        { chave: "dias_antecedencia_prazo", valor: d.dias_antecedencia_prazo },
      ];

      ok(await supabase.from("configuracoes").upsert(pares, { onConflict: "chave" }));
      return null;
    },
    ROTAS,
  );
}

export async function adicionarMotivoCancelamento(nome: string) {
  return executar<null>(
    "configuracoes",
    "adicionarMotivoCancelamento",
    async ({ supabase }) => {
      const n = validar(z.string().trim().min(3, "Informe o nome do motivo.").max(160), nome);
      ok(await supabase.from("motivos_cancelamento").insert({ nome: n, ativo: true }));
      return null;
    },
    ["/admin/configuracoes", "/cancelamentos", "/eventos"],
  );
}

export async function alternarMotivoCancelamento(id: number, ativo: boolean) {
  return executar<null>(
    "configuracoes",
    "alternarMotivoCancelamento",
    async ({ supabase }) => {
      const mid = validar(z.number().int().positive(), id);
      ok(await supabase.from("motivos_cancelamento").update({ ativo }).eq("id", mid));
      return null;
    },
    ["/admin/configuracoes", "/cancelamentos", "/eventos"],
  );
}

export async function carregarFeriadosAno(ano: number) {
  return executar<{ inseridos: number; ignorados: number }>(
    "configuracoes",
    "carregarFeriadosAno",
    async ({ supabase, sessao }) => {
      const a = validar(z.number().int().min(2020).max(2100), ano);
      const lista = feriadosNacionaisETocantins(a);
      const { data: existentes } = await supabase
        .from("agenda_itens")
        .select("data_inicio, titulo")
        .eq("tipo", "feriado")
        .gte("data_inicio", `${a}-01-01`)
        .lte("data_inicio", `${a}-12-31`);

      const chaves = new Set((existentes ?? []).map((e) => `${e.data_inicio}|${e.titulo.toLowerCase()}`));
      const novos = lista.filter((f) => !chaves.has(`${f.data}|${f.titulo.toLowerCase()}`));

      if (novos.length > 0) {
        ok(
          await supabase.from("agenda_itens").insert(
            novos.map((f) => ({
              titulo: f.titulo,
              tipo: "feriado" as const,
              data_inicio: f.data,
              data_fim: f.data,
              dia_inteiro: true,
              local: f.ambito,
              descricao: f.descricao,
              created_by: sessao.id,
            })),
          ),
        );
      }

      return { inseridos: novos.length, ignorados: lista.length - novos.length };
    },
    ROTAS,
  );
}

export async function adicionarFeriadoManual(entrada: unknown) {
  return executar<null>(
    "configuracoes",
    "adicionarFeriadoManual",
    async ({ supabase, sessao }) => {
      const d = validar(
        z.object({
          data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
          titulo: z.string().trim().min(3, "Informe o nome do feriado.").max(200),
          local: z.string().trim().max(120).optional().nullable(),
        }),
        entrada,
      );
      ok(
        await supabase.from("agenda_itens").insert({
          titulo: d.titulo,
          tipo: "feriado",
          data_inicio: d.data,
          data_fim: d.data,
          dia_inteiro: true,
          local: d.local || "Local",
          created_by: sessao.id,
        }),
      );
      return null;
    },
    ROTAS,
  );
}

export async function excluirFeriado(id: string) {
  return executar<null>(
    "exclusao_definitiva",
    "excluirFeriado",
    async ({ supabase }) => {
      const fid = validar(z.string().uuid(), id);
      ok(await supabase.from("agenda_itens").delete().eq("id", fid).eq("tipo", "feriado"));
      return null;
    },
    ROTAS,
  );
}
