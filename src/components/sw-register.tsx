"use client";

import { useEffect } from "react";

/** Registers the service worker in production builds. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // No service worker (private mode, old browser): the app still works
        // online and still saves to IndexedDB.
      });
  }, []);
  return null;
}
