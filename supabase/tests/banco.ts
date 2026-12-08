// Monta um Postgres embutido (PGlite) com o stub do Supabase e todas as migrations.
// Usado pelos testes (Vitest) e pelo script de verificação das migrations.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";

const RAIZ = join(__dirname, "..");

export function arquivosMigrations(): string[] {
  const dir = join(RAIZ, "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => join(dir, f));
}

export async function criarBanco(opcoes: { seed?: boolean } = {}): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { pg_trgm, unaccent } });
  await db.exec(readFileSync(join(RAIZ, "tests", "stub-supabase.sql"), "utf8"));
  for (const arquivo of arquivosMigrations()) {
    try {
      await db.exec(readFileSync(arquivo, "utf8"));
    } catch (e) {
      throw new Error(`Falha ao aplicar ${arquivo}: ${(e as Error).message}`);
    }
  }
  if (opcoes.seed) {
    await db.exec(readFileSync(join(RAIZ, "seed.sql"), "utf8"));
  }
  return db;
}

/** Cria um usuário em auth.users (o trigger gera o profile) e opcionalmente define o papel. */
export async function criarUsuario(
  db: PGlite,
  email: string,
  papel?: "admin" | "gestor" | "atendente" | "leitor",
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [email, JSON.stringify({ nome: email.split("@")[0] })],
  );
  const id = rows[0].id;
  if (papel) await db.query("update public.profiles set papel = $1 where id = $2", [papel, id]);
  return id;
}

/**
 * Executa `fn` como um usuário autenticado (papel "authenticated" + claims do JWT),
 * para que a RLS seja aplicada como no Supabase.
 */
export async function comoUsuario<T>(
  db: PGlite,
  userId: string | null,
  fn: (tx: Pick<PGlite, "query" | "exec">) => Promise<T>,
  role: "authenticated" | "service_role" = "authenticated",
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await tx.query("select set_config('request.jwt.claim.role', $1, true)", [role]);
    await tx.exec(`set local role ${role}`);
    return fn(tx as unknown as Pick<PGlite, "query" | "exec">);
  });
}
