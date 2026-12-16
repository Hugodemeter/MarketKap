// Applique les migrations SQL sur la base de production avant le build.
// Sans DATABASE_URL (développement local avec PGlite), ne fait rien : l'application migre elle-même.
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  if (process.env.VERCEL) {
    console.error("DATABASE_URL manquante : ajoutez l'URL de votre base Neon dans les variables d'environnement Vercel.");
    process.exit(1);
  }
  console.log("Migrations : pas de DATABASE_URL, base locale PGlite migrée au démarrage.");
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  console.log("Migrations appliquées.");
} catch (e) {
  console.error("Échec des migrations :", e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
