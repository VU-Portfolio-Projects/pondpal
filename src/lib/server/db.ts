import { getDatabase } from "@netlify/database";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import * as schema from "../../../db/schema";

function connect() {
  // Netlify sets NETLIFY_DB_URL and picks the driver: plain `pg` on a server
  // (local dev), Neon's serverless driver inside functions.
  const connection = getDatabase();
  return connection.driver === "serverless"
    ? drizzleNeon({ client: connection.pool, schema })
    : drizzlePg({ client: connection.pool, schema });
}

export type Db = ReturnType<typeof connect>;

let cached: Db | undefined;

export function db(): Db {
  cached ??= connect();
  return cached;
}

export { schema };
