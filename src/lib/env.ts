import { z } from "zod";

const schema = z.object({
  /** Signs the session cookie. Set on Vercel for production, preview and development. */
  SESSION_SECRET: z.string().min(24),
});

let cached: z.infer<typeof schema> | undefined;

/** Validated on first use, so a missing variable fails loudly with its name. */
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse({
    SESSION_SECRET:
      process.env.SESSION_SECRET ??
      // Local development only: `next dev` without the Vercel environment.
      (process.env.NODE_ENV !== "production" ? "pondpal-local-development-secret" : undefined),
  });
  if (!parsed.success) {
    throw new Error(
      `Missing or invalid environment variables: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  }
  cached = parsed.data;
  return cached;
}

const databaseUrlSchema = z
  .string()
  .regex(/^postgres(ql)?:\/\//, "must be a postgres:// connection string");

/**
 * The Postgres connection string. On Vercel it is set by the Neon
 * integration; locally `.env.development.local` / `.env.production.local`
 * point it at the Docker database.
 */
export function databaseUrl(): string {
  const parsed = databaseUrlSchema.safeParse(process.env.DATABASE_URL);
  if (!parsed.success) {
    throw new Error("Missing or invalid environment variable: DATABASE_URL");
  }
  return parsed.data;
}
