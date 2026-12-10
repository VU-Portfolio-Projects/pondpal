import { z } from "zod";
import { env } from "./env";

/**
 * The session is a small JSON payload plus an HMAC-SHA256 signature, kept in
 * an http-only cookie. Web Crypto only, so the same code runs in Server
 * Actions, Server Components and the sync route, on Node or an edge runtime.
 */
export const SESSION_COOKIE = "pp_session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 14;

const sessionSchema = z.object({
  uid: z.string(),
  farmId: z.string(),
  role: z.enum(["owner", "technician"]),
  name: z.string(),
  exp: z.number(),
});
export type Session = z.infer<typeof sessionSchema>;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(env().SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function sealSession(session: Omit<Session, "exp">): Promise<string> {
  const payload: Session = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_S,
  };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await key(), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function openSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await key(),
      fromBase64Url(sig),
      encoder.encode(body),
    );
    if (!valid) return null;
    const parsed = sessionSchema.safeParse(
      JSON.parse(new TextDecoder().decode(fromBase64Url(body))),
    );
    if (!parsed.success) return null;
    if (parsed.data.exp < Date.now() / 1000) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
