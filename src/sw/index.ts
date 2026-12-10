/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, Serwist, StaleWhileRevalidate } from "serwist";
import { LOCALE_MARKER, PAGE_CACHE, SYNC_TAG } from "@/lib/offline/constants";
import { flushOutbox } from "@/lib/offline/flush";
import en from "../../messages/en.json";
import te from "../../messages/te.json";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const NETWORK_TIMEOUT_MS = 4000;

/**
 * Pages: network first, falling back to the copy this phone saved last time.
 * Every screen a technician needs at the pond (pond list, pond page, log form)
 * is put into PAGE_CACHE by the app while there is signal, so a cold start in
 * airplane mode still opens the app.
 */
async function handleNavigation(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const cache = await caches.open(PAGE_CACHE);

  // "/" is a redirect to the visitor's language (the installed app starts
  // here). Online, the server decides from the language cookie; offline, send
  // the phone to the saved pond list in the language of the saved pages.
  if (url.pathname === "/") {
    const savedRoot = async () => {
      const marker = await cache.match(LOCALE_MARKER);
      const locale = marker ? await marker.text() : "en";
      const target = `/${locale === "te" ? "te" : "en"}/ponds`;
      return (await cache.match(target, { ignoreVary: true })) ? Response.redirect(new URL(target, url), 302) : undefined;
    };
    if (!self.navigator.onLine) {
      const saved = await savedRoot();
      if (saved) return saved;
    }
    try {
      return await fetch(request);
    } catch {
      const saved = await savedRoot();
      if (saved) return saved;
    }
  }
  const cached = await cache.match(url.pathname, { ignoreVary: true });

  // The phone itself says there is no connection: answer from the saved copy
  // straight away instead of waiting for a request that cannot succeed.
  if (cached && !self.navigator.onLine) return cached;

  const fromNetwork = fetch(request).then((response) => {
    if (response.ok && response.type === "basic" && !response.redirected) {
      void cache.put(url.pathname, response.clone());
    }
    return response;
  });

  try {
    if (!cached) return await fromNetwork;
    // With a saved copy in hand, do not make the user wait on a weak signal.
    const winner = await Promise.race([
      fromNetwork,
      new Promise<"timeout">((resolve) =>
        setTimeout(() => resolve("timeout"), NETWORK_TIMEOUT_MS),
      ),
    ]);
    if (winner !== "timeout") return winner;
    fromNetwork.catch(() => undefined);
    return cached;
  } catch {
    if (cached) return cached;
    const locale = url.pathname.split("/")[1] === "te" ? "te" : "en";
    const fallback = await cache.match(`/${locale}/offline`, { ignoreVary: true });
    if (fallback) return fallback;
    const words = locale === "en" ? en.offlinePage : te.offlinePage;
    return new Response(
      `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PondPal</title><body style="font:700 19px/1.6 system-ui,sans-serif;padding:28px;color:#06181b;background:#fff"><h1 style="font-size:26px">${words.title}</h1><p>${words.body}</p><p>${words.safe}</p></body></html>`,
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: { cleanupOutdatedCaches: true },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      // Data never comes from a cache: /api/sync is the only source of truth.
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/api/"),
      handler: ({ request }) => fetch(request),
    },
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: ({ request }) => handleNavigation(request),
    },
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({
        cacheName: "pp-static-v1",
        plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 60 })],
      }),
    },
    {
      matcher: ({ request, sameOrigin }) =>
        sameOrigin && ["font", "image", "style", "manifest"].includes(request.destination),
      handler: new StaleWhileRevalidate({ cacheName: "pp-assets-v1" }),
    },
  ],
});

serwist.addEventListeners();

// Saved pages point at the JavaScript files of the build that made them. A
// new build installs a new service worker, and that is the moment to drop
// them; the app saves fresh copies the next time it syncs. This runs at
// install, before this worker controls any page, so it cannot race with a page
// that is saving copies under this worker.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.delete(PAGE_CACHE));
});

interface SyncEventLike extends ExtendableEvent {
  tag: string;
}

// Background Sync (Chromium on Android). The browser fires this when signal
// returns, even if PondPal is closed. iOS Safari has no Background Sync; there
// the app syncs on open and on the `online` event instead.
self.addEventListener("sync", (event) => {
  const syncEvent = event as SyncEventLike;
  if (syncEvent.tag !== SYNC_TAG) return;
  syncEvent.waitUntil(
    (async () => {
      const result = await flushOutbox();
      const windows = await self.clients.matchAll({ type: "window" });
      for (const client of windows) client.postMessage({ type: "pp-synced", result });
      // Throwing makes the browser retry later with backoff.
      if (!result.ok) throw new Error("PondPal sync did not finish");
    })(),
  );
});
