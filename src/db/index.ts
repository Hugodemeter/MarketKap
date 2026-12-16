import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import * as schema from "./schema";

const migrationsFolder = path.join(process.cwd(), "drizzle");

function create() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const db = drizzlePg(new Pool({ connectionString: url }), { schema });
    return { db, ready: migratePg(db, { migrationsFolder }) };
  }
  // Développement : Postgres embarqué (WASM), stocké dans ./.data
  const dir = path.join(process.cwd(), ".data", "pglite");
  mkdirSync(dir, { recursive: true });
  const db = drizzleLite(dir, { schema });
  return { db, ready: migrateLite(db, { migrationsFolder }) };
}

type Conn = ReturnType<typeof create>;
const g = globalThis as unknown as { __boussoleDb?: Conn };

/** Renvoie la base (connexion ouverte au premier appel), migrations appliquées. */
export async function getDb() {
  const conn = (g.__boussoleDb ??= create());
  await conn.ready;
  return conn.db as unknown as ReturnType<typeof drizzlePg<typeof schema>>;
}
export { schema };
