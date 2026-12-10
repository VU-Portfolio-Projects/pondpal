"use client";

import { useEffect } from "react";

/** Read by the "/" redirect in next.config.ts. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/**
 * Remembers the language this visitor last used, so "/" (and the installed
 * app's start URL) opens in it next time. First visit: English.
 */
export function LocaleMemory({ locale }: { locale: string }) {
  useEffect(() => {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  }, [locale]);
  return null;
}
