"use client";

import { LOCALE_MARKER, PAGE_CACHE, SYNC_TAG } from "./constants";
import { localDb } from "./db";
import { flushOutbox, type FlushFailure, type FlushResult } from "./flush";

export type SyncPhase = "idle" | "syncing";

interface SyncState {
  phase: SyncPhase;
  lastFailure: FlushFailure | null;
}

let state: SyncState = { phase: "idle", lastFailure: null };
const listeners = new Set<() => void>();

function set(next: Partial<SyncState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSyncState = () => state;
const serverState: SyncState = { phase: "idle", lastFailure: null };
export const getServerSyncState = () => serverState;

/** Fired on `window` after a sync that stored or downloaded something. */
export const SYNCED_EVENT = "pondpal:synced";

let inFlight: Promise<FlushResult> | null = null;

/** Sync now, from the page. Safe to call as often as you like. */
export function syncNow(): Promise<FlushResult> {
  if (inFlight) return inFlight;
  set({ phase: "syncing" });
  const started = Date.now();
  inFlight = flushOutbox()
    .catch((): FlushResult => ({ ok: false, reason: "server", sent: 0, pulled: 0 }))
    .then(async (result) => {
      // Keep "Syncing" on screen long enough to be read: the chip is the
      // technician's proof that the entry left the phone.
      const shown = Date.now() - started;
      if (result.sent > 0 && shown < 700) await new Promise((r) => setTimeout(r, 700 - shown));
      set({ phase: "idle", lastFailure: result.ok ? null : (result.reason ?? "server") });
      if (result.ok && (result.sent > 0 || result.pulled > 0)) {
        window.dispatchEvent(new CustomEvent(SYNCED_EVENT, { detail: result }));
      }
      return result;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

interface SyncManagerLike {
  register(tag: string): Promise<void>;
}

/**
 * Called after every save. Asks the browser for a Background Sync (Chromium on
 * Android: the entry goes out when signal returns, even with PondPal closed),
 * then tries right away if the phone thinks it is online.
 */
export async function requestSync(): Promise<void> {
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      const manager = (registration as unknown as { sync?: SyncManagerLike } | undefined)?.sync;
      await manager?.register(SYNC_TAG);
    }
  } catch {
    // iOS Safari and Firefox have no Background Sync. The `online` event and
    // the next app open cover them.
  }
  if (navigator.onLine) void syncNow();
}

/**
 * Saves the screens a technician needs at the pond into the service worker's
 * page cache while there is signal, so each one opens in airplane mode even if
 * it was never visited.
 */
let warming = false;
let warmAgain = false;

export async function warmPages(locale: string): Promise<void> {
  if (process.env.NODE_ENV !== "production") return;
  if (!("caches" in window) || !navigator.serviceWorker?.controller) return;
  if (warming) {
    // A sync may have brought new ponds while the first pass was running.
    warmAgain = true;
    return;
  }
  warming = true;
  try {
    do {
      warmAgain = false;
      await warm(locale);
    } while (warmAgain);
  } finally {
    warming = false;
  }
}

async function warm(locale: string): Promise<void> {
  const ponds = await localDb().ponds.toArray();
  const paths = [
    `/${locale}/offline`,
    `/${locale}/ponds`,
    ...ponds.flatMap((p) => [`/${locale}/ponds/${p.id}`, `/${locale}/ponds/${p.id}/log`]),
  ];
  const cache = await caches.open(PAGE_CACHE);
  await cache.put(LOCALE_MARKER, new Response(locale, { headers: { "Content-Type": "text/plain" } }));
  for (const path of paths) {
    try {
      if (await cache.match(path, { ignoreVary: true })) continue;
      const response = await fetch(path, { credentials: "same-origin" });
      if (response.ok && !response.redirected) await cache.put(path, response);
    } catch {
      return; // Signal dropped: try again after the next sync.
    }
  }
}

export async function clearPageCache(): Promise<void> {
  if ("caches" in window) await caches.delete(PAGE_CACHE);
}
