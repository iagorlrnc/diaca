// Script CLI para simular ou importar a planilha DIACA no Supabase usando o mesmo parser da interface.
// Uso:
//   npx tsx scripts/importar-planilha.ts "DIACA 2026_Secretaria Academica.xlsx" 2026
//   npx tsx scripts/importar-planilha.ts "DIACA 2026_Secretaria Academica.xlsx" 2026 --aplicar [--justificativa "..."]
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { lerPlanilha } from "../src/features/importacao/ler-xlsx";
import { analisarPlanilha } from "../src/features/importacao/parser";
import { hojeISO } from "../src/lib/datas";
import type { Database, Json } from "../src/lib/supabase/database.types";

function carregarEnvLocal() {
  const arq = resolve(process.cwd(), ".env.local");
  if (!existsSync(arq)) return;
  for (const linha of readFileSync(arq, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, chave, bruto] = m;
    if (!process.env[chave]) {
      process.env[chave] = bruto.replace(/^["']|["']$/g, "");
    }
  }
}

async function main() {
  carregarEnvLocal();
  const args = process.argv.slice(2);
  const aplicar = args.includes("--aplicar");
  const idxJust = args.indexOf("--justificativa");
  const justificativa = idxJust >= 0 ? args[idxJust + 1] ?? null : null;
  const posicionais = args.filter((a, i) => !a.startsWith("--") && (idxJust < 0 || i !== idxJust + 1));

  const caminho = resolve(process.cwd(), posicionais[0] ?? "DIACA 2026_Secretaria Academica.xlsx");
  const ano = Number(posicionais[1] ?? 2026);

  if (!existsSync(caminho)) {
    console.error(`Arquivo não encontrado: ${caminho}`);
    process.exit(1);
  }

  console.log(`Lendo ${caminho} (exercício ${ano})…`);
  const bruta = lerPlanilha(readFileSync(caminho));
  const analise = analisarPlanilha(bruta, { ano, hoje: hojeISO() });

  console.log("\nResumo da análise:");
  console.log(`  Pessoas:       ${analise.plano.pessoas.length}`);
  console.log(`  Eventos:       ${analise.plano.eventos.length}`);
  console.log(`  Solicitações:  ${analise.plano.solicitacoes.length}`);
  console.log(`  Cancelamentos: ${analise.plano.cancelamentos.length}`);
  console.log(`  Atendimentos:  ${analise.plano.atendimentos.length}`);
  console.log(`  Pendências:    ${analise.pendencias.filter((p) => p.gravidade === "revisar").length} para revisar`);

  console.log("\nConferência Consolidação (esperado → calculado):");
  const t = analise.totais;
  console.log(
    `  IA=${t.esperado.informacao_academica}→${t.calculado.informacao_academica} | Canc=${t.esperado.cancelamento}→${t.calculado.cancelamento} | Ext=${t.esperado.atendimento_externo}→${t.calculado.atendimento_externo} | Int=${t.esperado.atendimento_interno}→${t.calculado.atendimento_interno}`,
  );
  console.log(
    `  Registros: Doc=${t.calculado.registro_documentacao}, Ativ=${t.calculado.registro_atividade_educacional}, Análise=${t.calculado.analise_documentacao}`,
  );

  const divergentes = analise.comparacao.filter((c) => !c.ok);
  if (divergentes.length > 0) {
    console.warn(`\nATENÇÃO: ${divergentes.length} mês(es) com diferença:`, divergentes.map((d) => d.rotulo).join(", "));
  }

  if (!aplicar) {
    console.log("\nModo simulação concluído (nada gravado). Use --aplicar para gravar no Supabase.");
    return;
  }

  if (divergentes.length > 0 && (!justificativa || justificativa.trim().length < 10)) {
    console.error("Há divergências na Consolidação. Informe --justificativa \"...\" (mín. 10 caracteres).");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Configure NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local ou ambiente.");
    process.exit(1);
  }

  const supabase = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("importar_planilha", {
    p_plano: analise.plano as unknown as Json,
    p_justificativa: justificativa,
  });

  if (error) {
    console.error("Falha ao importar no Supabase:", error.message);
    process.exit(1);
  }
  console.log("\nImportação aplicada com sucesso:", data);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
