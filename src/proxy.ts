import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { openSession, SESSION_COOKIE } from "@/lib/session";

const intl = createMiddleware(routing);
const PROTECTED = /^\/(te|en)\/ponds(\/|$)/;

/**
 * Two jobs: send `/` to the right language, and keep the farm's pages behind
 * the signed session cookie. A phone with no signal never reaches this code:
 * the service worker answers from its page cache, and the data on those pages
 * comes from the phone's own IndexedDB.
 */
export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = PROTECTED.exec(pathname);
  if (match) {
    const session = await openSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!session) {
      const url = request.nextUrl.clone();
      url.pathname = `/${match[1]}`;
      url.search = "?signin=1";
      return NextResponse.redirect(url);
    }
  }
  return intl(request);
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
