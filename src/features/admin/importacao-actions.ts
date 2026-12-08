"use server";
import { z } from "zod";
import { ErroValidacao, validar } from "@/lib/acao";
import { executar, ok } from "@/features/comum/servidor";
import { lerPlanilha } from "@/features/importacao/ler-xlsx";
import { analisarPlanilha } from "@/features/importacao/parser";
import type { AnaliseImportacao, DecisoesRevisao, PlanilhaBruta, PlanoImportacao } from "@/features/importacao/tipos";
import { hojeISO } from "@/lib/datas";
import type { Json } from "@/lib/supabase/database.types";

const ROTAS = [
  "/admin/importacao",
  "/painel",
  "/consolidacao",
  "/solicitacoes",
  "/registros",
  "/cancelamentos",
  "/atendimentos",
  "/eventos",
  "/pessoas",
  "/calendario",
  "/quantitativo",
];

/** Passo 1 → 2: lê o .xlsx no servidor (simulação, nada é gravado) e devolve a análise + planilha bruta. */
export async function analisarArquivoImportacao(form: FormData) {
  return executar<{ bruta: PlanilhaBruta; analise: AnaliseImportacao }>(
    "importacao",
    "analisarArquivoImportacao",
    async () => {
      const arquivo = form.get("arquivo");
      const ano = validar(z.coerce.number().int().min(2020).max(2100), form.get("ano"));
      if (!(arquivo instanceof File) || arquivo.size === 0) {
        throw new ErroValidacao("Selecione um arquivo .xlsx para analisar.");
      }
      if (!arquivo.name.toLowerCase().endsWith(".xlsx")) {
        throw new ErroValidacao("Envie uma planilha no formato .xlsx.");
      }
      if (arquivo.size > 12 * 1024 * 1024) {
        throw new ErroValidacao("O arquivo excede o limite de 12 MB.");
      }
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const bruta = lerPlanilha(bytes);
      const analise = analisarPlanilha(bruta, { ano, hoje: hojeISO() });
      return { bruta, analise };
    },
  );
}

/** Passo 3: reaplica o analisador com as decisões de revisão do administrador (ainda simulação). */
export async function reanalisarComDecisoes(bruta: PlanilhaBruta, ano: number, decisoes: DecisoesRevisao) {
  return executar<AnaliseImportacao>("importacao", "reanalisarComDecisoes", async () => {
    const a = validar(z.number().int().min(2020).max(2100), ano);
    return analisarPlanilha(bruta, { ano: a, hoje: hojeISO(), decisoes });
  });
}

/** Passo 4: grava tudo em uma única transação via RPC importar_planilha (exige justificativa se houver divergência). */
export async function confirmarImportacaoPlanilha(plano: PlanoImportacao, justificativa: string | null) {
  return executar<{ pessoas: number; eventos: number; solicitacoes: number; cancelamentos: number; atendimentos: number }>(
    "importacao",
    "confirmarImportacaoPlanilha",
    async ({ supabase }) => {
      const temDiferenca = (plano.comparacao ?? []).some((c) => !c.ok);
      if (temDiferenca && (!justificativa || justificativa.trim().length < 10)) {
        throw new ErroValidacao(
          "Há diferença entre os números calculados e a referência da planilha. Informe uma justificativa (mínimo 10 caracteres).",
        );
      }
      const res = ok(
        await supabase.rpc("importar_planilha", {
          p_plano: plano as unknown as Json,
          p_justificativa: justificativa?.trim() || null,
        }),
      );
      return res as { pessoas: number; eventos: number; solicitacoes: number; cancelamentos: number; atendimentos: number };
    },
    ROTAS,
  );
}
