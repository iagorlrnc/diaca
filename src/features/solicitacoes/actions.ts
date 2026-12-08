"use server";
import { z } from "zod";
import { ErroValidacao, validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import type { ConflitoResumo } from "@/features/eventos/actions";
import { hojeISO } from "@/lib/datas";
import { separarPessoas } from "@/lib/nomes";
import { normalizarSei } from "@/lib/sei";
import type { SolicitacaoResumo } from "@/lib/supabase/database.types";
import { chaveBusca } from "@/lib/texto";
import { gradeLinhaSchema, loteSchema, solicitacaoSchema, statusEditavelEnum } from "./schemas";

const ROTAS = ["/solicitacoes", "/registros", "/painel", "/consolidacao", "/calendario", "/eventos", "/pessoas", "/quantitativo"];

async function resolverOuCriarPessoas(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>,
  textoNomes: string,
  userId: string,
): Promise<string[]> {
  const { nomes } = separarPessoas(textoNomes);
  if (nomes.length === 0) return [];
  const chaves = nomes.map((n) => chaveBusca(n.nome));
  const { data: existentes } = await supabase.from("pessoas").select("id, nome_busca").in("nome_busca", chaves);
  const mapa = new Map((existentes ?? []).map((p) => [p.nome_busca, p.id]));
  const ids: string[] = [];

  for (const n of nomes) {
    const ch = chaveBusca(n.nome);
    let pid = mapa.get(ch);
    if (!pid) {
      const criada = ok(
        await supabase
          .from("pessoas")
          .insert({ nome: n.nome, tipo: n.tipo ?? "servidor", created_by: userId })
          .select("id")
          .single(),
      );
      pid = criada.id;
      mapa.set(ch, pid);
    }
    if (!ids.includes(pid)) ids.push(pid);
  }
  return ids;
}

async function checarConflitos(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>,
  eventoId: string | null | undefined,
  participanteIds: string[],
  solicitacaoId: string,
): Promise<ConflitoResumo[]> {
  if (!eventoId || participanteIds.length === 0) return [];
  const { data: ev } = await supabase.from("eventos").select("data_inicio, data_fim").eq("id", eventoId).maybeSingle();
  if (!ev?.data_inicio) return [];
  const { data: conf } = await supabase.rpc("conflitos_pessoas", {
    p_pessoas: participanteIds,
    p_inicio: ev.data_inicio,
    p_fim: ev.data_fim ?? ev.data_inicio,
    p_ignorar_evento: eventoId,
    p_ignorar_solicitacao: solicitacaoId,
  });
  return (conf ?? []).map((c) => ({
    pessoa_nome: c.pessoa_nome,
    evento_nome: c.evento_nome,
    evento_inicio: c.evento_inicio,
    evento_fim: c.evento_fim,
  }));
}

export async function salvarSolicitacao(entrada: unknown) {
  return executar<{ id: string; numero: number | null; conflitos: ConflitoResumo[] }>(
    "escrever",
    "salvarSolicitacao",
    async ({ supabase, sessao }) => {
      const d = validar(solicitacaoSchema, entrada);
      const dataEntrega =
        d.status === "entregue" ? d.data_entrega || hojeISO() : d.data_entrega || null;

      let id = d.id;
      let numero: number | null = null;

      if (id) {
        const atual = ok(await supabase.from("solicitacoes").select("status").eq("id", id).single());
        const statusPermitido =
          atual.status === "cancelada" || atual.status === "parcialmente_cancelada"
            ? atual.status
            : d.status === "cancelada" || d.status === "parcialmente_cancelada"
              ? atual.status
              : d.status;

        const atualizada = ok(
          await supabase
            .from("solicitacoes")
            .update({
              data_registro: d.data_registro,
              tipo: d.tipo,
              processo_sei: d.processo_sei,
              evento_id: d.evento_id ?? null,
              descricao: d.descricao,
              status: statusPermitido,
              data_entrega: dataEntrega,
              responsavel_id: d.responsavel_id ?? null,
              observacoes: d.observacoes || null,
            })
            .eq("id", id)
            .select("id, numero")
            .single(),
        );
        numero = atualizada.numero;

        // Sincroniza participantes (preserva cancelados para manter a rastreabilidade)
        const { data: atuais } = await supabase
          .from("solicitacao_participantes")
          .select("id, pessoa_id, situacao")
          .eq("solicitacao_id", id);

        const mapaAtuais = new Map((atuais ?? []).map((p) => [p.pessoa_id, p]));
        const desejados = new Set(d.participante_ids);

        const removerIds = (atuais ?? [])
          .filter((p) => p.situacao === "ativo" && !desejados.has(p.pessoa_id))
          .map((p) => p.id);
        if (removerIds.length > 0) {
          ok(await supabase.from("solicitacao_participantes").delete().in("id", removerIds));
        }

        const novos = d.participante_ids.filter((pid) => !mapaAtuais.has(pid));
        if (novos.length > 0) {
          ok(
            await supabase
              .from("solicitacao_participantes")
              .insert(novos.map((pessoa_id) => ({ solicitacao_id: id!, pessoa_id }))),
          );
        }
      } else {
        const statusInicial =
          d.status === "cancelada" || d.status === "parcialmente_cancelada" ? "pendente" : d.status;

        const criada = ok(
          await supabase
            .from("solicitacoes")
            .insert({
              data_registro: d.data_registro,
              tipo: d.tipo,
              processo_sei: d.processo_sei,
              evento_id: d.evento_id ?? null,
              descricao: d.descricao,
              quantidade_pessoas: Math.max(d.participante_ids.length, 1),
              status: statusInicial,
              data_entrega: dataEntrega,
              responsavel_id: d.responsavel_id ?? sessao.id,
              observacoes: d.observacoes || null,
              created_by: sessao.id,
            })
            .select("id, numero")
            .single(),
        );
        id = criada.id;
        numero = criada.numero;

        if (d.participante_ids.length > 0) {
          ok(
            await supabase
              .from("solicitacao_participantes")
              .insert(d.participante_ids.map((pessoa_id) => ({ solicitacao_id: id!, pessoa_id }))),
          );
        }
      }

      const conflitos = await checarConflitos(supabase, d.evento_id, d.participante_ids, id);
      return { id, numero, conflitos };
    },
    ROTAS,
  );
}

export async function alterarStatusEmMassa(ids: string[], status: "pendente" | "em_andamento" | "entregue") {
  return executar<number>(
    "escrever",
    "alterarStatusEmMassa",
    async ({ supabase }) => {
      const lista = validar(z.array(z.string().uuid()).min(1, "Selecione ao menos um item."), ids);
      const st = validar(statusEditavelEnum, status);
      const patch: { status: typeof st; data_entrega?: string } = { status: st };
      if (st === "entregue") patch.data_entrega = hojeISO();
      const atualizadas = ok(
        await supabase
          .from("solicitacoes")
          .update(patch)
          .in("id", lista)
          .not("status", "in", "(cancelada,parcialmente_cancelada)")
          .select("id"),
      );
      return atualizadas.length;
    },
    ROTAS,
  );
}

export async function atribuirResponsavelEmMassa(ids: string[], responsavelId: string | null) {
  return executar<number>(
    "escrever",
    "atribuirResponsavelEmMassa",
    async ({ supabase }) => {
      const lista = validar(z.array(z.string().uuid()).min(1, "Selecione ao menos um item."), ids);
      const resp = responsavelId ? validar(z.string().uuid(), responsavelId) : null;
      const atualizadas = ok(await supabase.from("solicitacoes").update({ responsavel_id: resp }).in("id", lista).select("id"));
      return atualizadas.length;
    },
    ROTAS,
  );
}

export async function excluirSolicitacaoLogico(id: string, motivo: string) {
  return executar<null>(
    "excluir_logico",
    "excluirSolicitacaoLogico",
    async ({ supabase }) => {
      const sid = validar(z.string().uuid(), id);
      const mot = validar(z.string().trim().min(3, "Informe o motivo da exclusão."), motivo);
      ok(await supabase.rpc("excluir_logico", { p_tabela: "solicitacoes", p_id: sid, p_motivo: mot }));
      return null;
    },
    ROTAS,
  );
}

export async function restaurarSolicitacao(id: string) {
  return executar<null>(
    "excluir_logico",
    "restaurarSolicitacao",
    async ({ supabase }) => {
      const sid = validar(z.string().uuid(), id);
      ok(await supabase.rpc("restaurar_logico", { p_tabela: "solicitacoes", p_id: sid }));
      return null;
    },
    ROTAS,
  );
}

export async function criarSolicitacoesEmLote(entrada: unknown) {
  return executar<{ criadas: number; pessoasTotal: number; conflitos: number }>(
    "escrever",
    "criarSolicitacoesEmLote",
    async ({ supabase, sessao }) => {
      const d = validar(loteSchema, entrada);
      let criadas = 0;
      let pessoasTotal = 0;
      let conflitos = 0;

      // Valida todas as linhas primeiro
      const preparadas: { sei: string; textoNomes: string }[] = [];
      for (let i = 0; i < d.linhas.length; i++) {
        const sei = normalizarSei(d.linhas[i].sei);
        if (!sei) throw new ErroValidacao(`Linha ${i + 1}: SEI "${d.linhas[i].sei}" inválido.`);
        const { nomes } = separarPessoas(d.linhas[i].pessoas);
        if (nomes.length === 0) throw new ErroValidacao(`Linha ${i + 1}: informe ao menos um nome válido.`);
        preparadas.push({ sei, textoNomes: d.linhas[i].pessoas });
      }

      const dataEntrega = d.status === "entregue" ? hojeISO() : null;

      for (const item of preparadas) {
        const pids = await resolverOuCriarPessoas(supabase, item.textoNomes, sessao.id);
        const criada = ok(
          await supabase
            .from("solicitacoes")
            .insert({
              data_registro: d.data_registro,
              tipo: d.tipo,
              processo_sei: item.sei,
              evento_id: d.evento_id,
              descricao: d.descricao,
              quantidade_pessoas: Math.max(pids.length, 1),
              status: d.status,
              data_entrega: dataEntrega,
              responsavel_id: d.responsavel_id ?? sessao.id,
              created_by: sessao.id,
            })
            .select("id")
            .single(),
        );
        if (pids.length > 0) {
          ok(
            await supabase
              .from("solicitacao_participantes")
              .insert(pids.map((pessoa_id) => ({ solicitacao_id: criada.id, pessoa_id }))),
          );
          const conf = await checarConflitos(supabase, d.evento_id, pids, criada.id);
          conflitos += conf.length;
        }
        criadas++;
        pessoasTotal += pids.length;
      }

      return { criadas, pessoasTotal, conflitos };
    },
    ROTAS,
  );
}

export async function salvarLinhaGrade(entrada: unknown) {
  return executar<SolicitacaoResumo>(
    "escrever",
    "salvarLinhaGrade",
    async ({ supabase, sessao }) => {
      const bruto = entrada as Record<string, unknown>;
      const seiNorm = normalizarSei(String(bruto?.processo_sei ?? ""));
      const d = validar(gradeLinhaSchema, { ...bruto, processo_sei: seiNorm ?? String(bruto?.processo_sei ?? "") });

      const pids = d.nomes ? await resolverOuCriarPessoas(supabase, d.nomes, sessao.id) : [];
      if (d.tipo === "informacao_academica" && pids.length === 0) {
        throw new ErroValidacao("Informe ao menos um solicitante (mínimo 3 letras).");
      }

      let id = d.id;
      const dataEntrega = d.status === "entregue" ? hojeISO() : null;

      if (id) {
        const atual = ok(await supabase.from("solicitacoes").select("status, data_entrega").eq("id", id).single());
        const statusFinal =
          atual.status === "cancelada" || atual.status === "parcialmente_cancelada" ? atual.status : d.status;

        ok(
          await supabase
            .from("solicitacoes")
            .update({
              data_registro: d.data_registro,
              processo_sei: d.processo_sei,
              descricao: d.descricao,
              status: statusFinal,
              data_entrega: statusFinal === "entregue" ? atual.data_entrega ?? hojeISO() : null,
              observacoes: d.observacoes || null,
            })
            .eq("id", id),
        );

        // Atualiza participantes ativos
        const { data: atuais } = await supabase
          .from("solicitacao_participantes")
          .select("id, pessoa_id, situacao")
          .eq("solicitacao_id", id);
        const mapa = new Map((atuais ?? []).map((p) => [p.pessoa_id, p]));
        const desejados = new Set(pids);
        const remover = (atuais ?? []).filter((p) => p.situacao === "ativo" && !desejados.has(p.pessoa_id)).map((p) => p.id);
        if (remover.length > 0) ok(await supabase.from("solicitacao_participantes").delete().in("id", remover));
        const novos = pids.filter((pid) => !mapa.has(pid));
        if (novos.length > 0) {
          ok(await supabase.from("solicitacao_participantes").insert(novos.map((pessoa_id) => ({ solicitacao_id: id!, pessoa_id }))));
        }
      } else {
        const criada = ok(
          await supabase
            .from("solicitacoes")
            .insert({
              data_registro: d.data_registro,
              tipo: d.tipo,
              processo_sei: d.processo_sei,
              descricao: d.descricao,
              quantidade_pessoas: Math.max(pids.length, 1),
              status: d.status,
              data_entrega: dataEntrega,
              responsavel_id: sessao.id,
              observacoes: d.observacoes || null,
              created_by: sessao.id,
            })
            .select("id")
            .single(),
        );
        id = criada.id;
        if (pids.length > 0) {
          ok(await supabase.from("solicitacao_participantes").insert(pids.map((pessoa_id) => ({ solicitacao_id: id!, pessoa_id }))));
        }
      }

      return ok(await supabase.from("vw_solicitacoes_resumo").select("*").eq("id", id).single());
    },
    ROTAS,
  );
}
