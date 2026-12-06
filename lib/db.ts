/**
 * Database access.
 *
 * Production: Neon Postgres, through DATABASE_URL (Vercel sets it when you add
 * Neon from the Marketplace).
 * Local development: with no DATABASE_URL, a Postgres that runs inside Node.js
 * (PGlite) and saves to the .data/ folder. No installation is necessary.
 *
 * Columns use only TEXT, INTEGER and BOOLEAN, so the two drivers return the
 * same JavaScript values. `seq` counts up with each new row: it gives lists a
 * stable order, even when two rows are created in the same millisecond.
 */

export type Row = Record<string, unknown>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS people (
     id TEXT PRIMARY KEY,
     seq SERIAL,
     token TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL,
     budget_cents INTEGER NOT NULL DEFAULT 0,
     is_child BOOLEAN NOT NULL DEFAULT FALSE,
     sent_at TEXT,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS gifts (
     id TEXT PRIMARY KEY,
     seq SERIAL,
     person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
     title TEXT NOT NULL,
     price_cents INTEGER NOT NULL,
     url TEXT,
     shipping_days INTEGER,
     buyer_id TEXT REFERENCES people(id) ON DELETE SET NULL,
     bought BOOLEAN NOT NULL DEFAULT FALSE,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     id INTEGER PRIMARY KEY,
     reyes_date TEXT,
     max_price_cents INTEGER,
     drawn_at TEXT
   )`,
  `INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`,
  // Added after the first version. A database that already has data keeps it.
  `ALTER TABLE gifts ADD COLUMN IF NOT EXISTS place TEXT`,
];

/**
 * The connection string that Vercel sets when Neon is connected to the project.
 * The usual name is DATABASE_URL. If the person gave the database a prefix in
 * Vercel, the name is different, so any variable that holds a Postgres address
 * is accepted. A pooled address is preferred: it is the one made for web apps.
 */
export function databaseUrl(): string | undefined {
  const env = process.env;
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.POSTGRES_URL) return env.POSTGRES_URL;
  const names = Object.keys(env).filter((name) => /^postgres(ql)?:\/\//.test(env[name] ?? ""));
  const pooled = names.find((name) => !/UNPOOLED|NON_POOLING|NO_SSL|PRISMA/.test(name));
  const name = pooled ?? names[0];
  return name ? env[name] : undefined;
}

async function connect(): Promise<Query> {
  const url = databaseUrl();
  let query: Query;

  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    query = async (text, params = []) => (await sql.query(text, params)) as Row[];
  } else if (process.env.VERCEL) {
    throw new Error(
      "Falta DATABASE_URL. En Vercel, abre Storage, añade Neon Postgres y vuelve a desplegar.",
    );
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR ?? ".data/pglite";
    const db = dir === "memory" ? new PGlite() : new PGlite(dir);
    query = async (text, params = []) => (await db.query(text, params)).rows as Row[];
  }

  for (const statement of SCHEMA) await query(statement);
  return query;
}

// One connection for each server process. `globalThis` keeps it when Next.js
// reloads modules in development.
const store = globalThis as unknown as { __amigoDb?: Promise<Query> };

export async function sql(text: string, params: unknown[] = []): Promise<Row[]> {
  if (!store.__amigoDb) {
    store.__amigoDb = connect().catch((error) => {
      store.__amigoDb = undefined;
      throw error;
    });
  }
  const query = await store.__amigoDb;
  return query(text, params);
}
