import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../../db/schema";
import { databaseUrl } from "../env";

function connect() {
  // One small pool per function instance. On Vercel, attachDatabasePool lets
  // Fluid Compute close idle connections before an instance is suspended.
  const pool = new Pool({ connectionString: databaseUrl(), max: 5, idleTimeoutMillis: 10_000 });
  attachDatabasePool(pool);
  return drizzle({ client: pool, schema });
}

export type Db = ReturnType<typeof connect>;

let cached: Db | undefined;

export function db(): Db {
  cached ??= connect();
  return cached;
}

export { schema };
