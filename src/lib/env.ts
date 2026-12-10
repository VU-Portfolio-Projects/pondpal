import { z } from "zod";

const schema = z.object({
  /** Signs the session cookie. Set on Netlify with `netlify env:set SESSION_SECRET ... --secret`. */
  SESSION_SECRET: z.string().min(24),
});

let cached: z.infer<typeof schema> | undefined;

/** Validated on first use, so a missing variable fails loudly with its name. */
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse({
    SESSION_SECRET:
      process.env.SESSION_SECRET ??
      // Local development only: `next dev` without Netlify's environment.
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
