import { cookies } from "next/headers";
import { openSession, SESSION_COOKIE, type Session } from "../session";

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return openSession(store.get(SESSION_COOKIE)?.value);
}
