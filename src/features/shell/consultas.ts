"use client";
import { useQuery } from "@tanstack/react-query";
import { diasEntre, hojeISO, limitesMes } from "@/lib/datas";
import { createClient } from "@/lib/supabase/client";

export function useSelos() {
  return useQuery({
    queryKey: ["selos"],
    queryFn: async () => {
      const supabase = createClient();
      const hoje = hojeISO();
      const [a, m] = hoje.split("-").map(Number);
      const { inicio, fim } = limitesMes(a, m);
      const [pend, canc, ate] = await Promise.all([
        supabase.from("solicitacoes").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("status", "pendente"),
        supabase
          .from("cancelamentos")
          .select("id", { count: "exact", head: true })
          .is("deleted_at", null)
          .is("desfeito_em", null)
          .gte("data_cancelamento", inicio)
          .lte("data_cancelamento", fim),
        supabase.from("atendimentos").select("quantidade").is("deleted_at", null).eq("data", hoje),
      ]);
      return {
        pendentes: pend.count ?? 0,
        cancelamentosMes: canc.count ?? 0,
        atendimentosHoje: (ate.data ?? []).reduce((s, r) => s + r.quantidade, 0),
      };
    },
  });
}

export type Alerta = { id: string; tipo: "atrasada" | "evento_proximo" | "sei_duplicado" | "conflito"; titulo: string; detalhe: string; href: string };

export function useAlertas() {
  return useQuery({
    queryKey: ["alertas"],
    queryFn: async (): Promise<Alerta[]> => {
      const supabase = createClient();
      const hoje = hojeISO();
      const { data: conf } = await supabase.from("configuracoes").select("valor").eq("chave", "dias_alerta_pendencia").maybeSingle();
      const dias = Number(conf?.valor ?? 5) || 5;
      const limite = new Date();
      limite.setDate(limite.getDate() - dias);
      const limiteISO = limite.toISOString().slice(0, 10);
      const em7 = new Date();
      em7.setDate(em7.getDate() + 7);
      const [atrasadas, proximos, duplicados, conflitos] = await Promise.all([
        supabase
          .from("solicitacoes")
          .select("id, numero, processo_sei, data_registro, mes, ano")
          .is("deleted_at", null)
          .eq("status", "pendente")
          .lt("data_registro", limiteISO)
          .order("data_registro")
          .limit(20),
        supabase
          .from("vw_eventos_resumo")
          .select("id, nome, data_inicio, qtd_pendentes")
          .gte("data_inicio", hoje)
          .lte("data_inicio", em7.toISOString().slice(0, 10))
          .gt("qtd_pendentes", 0)
          .limit(20),
        supabase.from("vw_sei_duplicados").select("processo_sei, quantidade").limit(20),
        supabase.from("vw_conflitos_agenda").select("*").gte("a_fim", hoje).limit(20),
      ]);
      const lista: Alerta[] = [];
      for (const s of atrasadas.data ?? []) {
        lista.push({
          id: `a-${s.id}`,
          tipo: "atrasada",
          titulo: `Solicitação N° ${s.numero} pendente há ${diasEntre(s.data_registro, hoje)} dias`,
          detalhe: `SEI ${s.processo_sei}`,
          href: `/solicitacoes?ver=${s.id}`,
        });
      }
      for (const e of proximos.data ?? []) {
        lista.push({
          id: `e-${e.id}`,
          tipo: "evento_proximo",
          titulo: `${e.nome}`,
          detalhe: `Começa em ${e.data_inicio?.split("-").reverse().join("/")} com ${e.qtd_pendentes} solicitação(ões) pendente(s)`,
          href: `/eventos?ver=${e.id}`,
        });
      }
      for (const d of duplicados.data ?? []) {
        lista.push({
          id: `d-${d.processo_sei}`,
          tipo: "sei_duplicado",
          titulo: `SEI ${d.processo_sei} duplicado`,
          detalhe: `${d.quantidade} solicitações de Informação Acadêmica com o mesmo número`,
          href: `/processos?sei=${d.processo_sei}`,
        });
      }
      for (const c of conflitos.data ?? []) {
        lista.push({
          id: `c-${c.pessoa_id}-${c.evento_a_id}-${c.evento_b_id}`,
          tipo: "conflito",
          titulo: `Conflito de agenda: ${c.pessoa_nome}`,
          detalhe: `${c.evento_a_nome} × ${c.evento_b_nome}`,
          href: `/pessoas?ver=${c.pessoa_id}`,
        });
      }
      return lista;
    },
  });
}
