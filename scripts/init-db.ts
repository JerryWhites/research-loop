/** Initialize the database schema. Idempotent. */
import { ensureSchema } from "@/lib/db/client";

async function main() {
  await ensureSchema();
  console.log("Schema applied.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
