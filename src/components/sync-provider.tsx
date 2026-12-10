"use client";

import { useLocale } from "next-intl";
import { useEffect } from "react";
import { localDb } from "@/lib/offline/db";
import { syncNow, warmPages } from "@/lib/offline/sync-client";

const RETRY_MS = 20_000;

/**
 * Decides when the phone syncs. Background Sync covers Chromium on Android;
 * everything here covers the rest (iOS Safari has no Background Sync):
 *   - when the app opens
 *   - when the `online` event fires
 *   - when the app comes back to the foreground
 *   - every 20 seconds while entries are still waiting
 */
export function SyncProvider({ active }: { active: boolean }) {
  const locale = useLocale();

  useEffect(() => {
    if (!active) return;
    let stopped = false;

    async function run() {
      if (stopped || !navigator.onLine) return;
      const result = await syncNow();
      if (result.ok && !stopped) void warmPages(locale);
    }

    const onOnline = () => void run();
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    const onMessage = (event: MessageEvent) => {
      // The service worker finished a Background Sync on its own.
      if ((event.data as { type?: string } | null)?.type === "pp-synced") void run();
    };

    // On the very first visit the service worker takes control a moment after
    // the first sync. Save the pages then, not at the next sync.
    const onController = () => void warmPages(locale);

    void run();
    navigator.serviceWorker?.addEventListener("controllerchange", onController);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const timer = window.setInterval(async () => {
      if ((await localDb().outbox.count()) > 0) void run();
    }, RETRY_MS);

    return () => {
      stopped = true;
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      navigator.serviceWorker?.removeEventListener("controllerchange", onController);
      window.clearInterval(timer);
    };
  }, [active, locale]);

  return null;
}
