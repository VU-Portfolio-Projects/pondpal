export const PAGE_CACHE = "pp-pages-v1";
export const SYNC_TAG = "pondpal-outbox";
export const LOCK_NAME = "pondpal-sync";

/**
 * Page-cache entry holding the language of the saved pages, so the service
 * worker can open "/" (the installed app's start URL) offline in that language.
 */
export const LOCALE_MARKER = "/__pp-locale";
