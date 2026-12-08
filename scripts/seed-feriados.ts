// Script independente para carregar os feriados nacionais e do Tocantins em agenda_itens (idempotente).
// Uso: npx tsx scripts/seed-feriados.ts [ano]
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { feriadosNacionaisETocantins } from "../src/lib/feriados";
import type { Database } from "../src/lib/supabase/database.types";

function carregarEnvLocal() {
  const arq = resolve(process.cwd(), ".env.local");
  if (!existsSync(arq)) return;
  for (const linha of readFileSync(arq, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, chave, bruto] = m;
    if (!process.env[chave]) process.env[chave] = bruto.replace(/^["']|["']$/g, "");
  }
}

async function main() {
  carregarEnvLocal();
  const ano = Number(process.argv[2] ?? new Date().getFullYear());
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Configure NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const supabase = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const lista = feriadosNacionaisETocantins(ano);
  const { data: existentes, error: errSel } = await supabase
    .from("agenda_itens")
    .select("data_inicio, titulo")
    .eq("tipo", "feriado")
    .gte("data_inicio", `${ano}-01-01`)
    .lte("data_inicio", `${ano}-12-31`);

  if (errSel) {
    console.error("Erro ao consultar feriados existentes:", errSel.message);
    process.exit(1);
  }

  const chaves = new Set((existentes ?? []).map((e) => `${e.data_inicio}|${e.titulo.toLowerCase()}`));
  const novos = lista.filter((f) => !chaves.has(`${f.data}|${f.titulo.toLowerCase()}`));

  if (novos.length > 0) {
    const { error } = await supabase.from("agenda_itens").insert(
      novos.map((f) => ({
        titulo: f.titulo,
        tipo: "feriado" as const,
        data_inicio: f.data,
        data_fim: f.data,
        dia_inteiro: true,
        local: f.ambito,
        descricao: f.descricao,
      })),
    );
    if (error) {
      console.error("Erro ao inserir feriados:", error.message);
      process.exit(1);
    }
  }

  console.log(`Feriados ${ano}: ${novos.length} inserido(s), ${lista.length - novos.length} já existente(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
