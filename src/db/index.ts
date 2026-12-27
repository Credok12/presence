import { mkdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

function open() {
  const file = process.env.PRESENCE_DB ?? path.join(process.cwd(), "data", "presence.db");
  mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  sqlite.pragma("foreign_keys = ON");
  return db;
}

type DB = ReturnType<typeof open>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const store = globalThis as unknown as { presenceDb?: DB };

/** Ouvre la base au premier appel, puis réutilise la même connexion. */
export function db(): DB {
  return (store.presenceDb ??= open());
}
