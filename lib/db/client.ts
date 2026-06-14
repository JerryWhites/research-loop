import { createClient, type Client } from "@libsql/client";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "@/lib/env";

let client: Client | null = null;

function localFilePath(url: string): string | null {
  // file:./data/x.db  ->  ./data/x.db
  if (url.startsWith("file:")) return url.slice("file:".length);
  return null;
}

export function getDb(): Client {
  if (client) return client;
  const url = config.databaseUrl();

  // Ensure the parent directory exists for local file databases, otherwise
  // libSQL throws on first write.
  const local = localFilePath(url);
  if (local) {
    try {
      mkdirSync(dirname(local), { recursive: true });
    } catch {
      /* already exists */
    }
  }

  client = createClient({
    url,
    authToken: config.databaseAuthToken(),
  });
  return client;
}

let schemaApplied = false;
/** Apply schema.sql (idempotent — uses IF NOT EXISTS throughout). */
export async function ensureSchema(): Promise<void> {
  if (schemaApplied) return;
  const db = getDb();
  const here = dirname(fileURLToPath(import.meta.url));
  let sql = readFileSync(`${here}/schema.sql`, "utf8");
  // Remote libSQL (Turso) manages its own storage and rejects connection
  // PRAGMAs like `journal_mode = WAL` over the HTTP protocol (HTTP 400 on the
  // whole batch). They're a local-file optimization, so strip standalone
  // PRAGMA statements when the database is remote.
  if (!localFilePath(config.databaseUrl())) {
    sql = sql.replace(/^[ \t]*PRAGMA\b[^;]*;[ \t]*$/gim, "");
  }
  // libSQL executeMultiple runs the whole script.
  await db.executeMultiple(sql);
  schemaApplied = true;
}
