// Verifica que as migrations aplicam do zero: npx tsx supabase/tests/aplicar.ts
import { criarBanco } from "./banco";

criarBanco()
  .then(async (db) => {
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
    );
    console.log(`Migrations aplicadas do zero. Tabelas e views em public: ${rows[0].n}`);
    await db.close();
  })
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
