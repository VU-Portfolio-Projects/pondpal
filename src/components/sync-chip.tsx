"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useLocalSession, useOnline, useSyncState, useWaitingCount } from "@/lib/offline/hooks";
import { syncNow } from "@/lib/offline/sync-client";

/**
 * Always on screen. Three states, in the technician's words:
 *   Saved on phone, N waiting   entries exist only on this phone
 *   Syncing                     they are being sent right now
 *   All synced                  the server has everything
 * Colour is never the only signal: each state has its own icon and text.
 */
export function SyncChip() {
  const t = useTranslations("sync");
  const format = useFormatter();
  const waiting = useWaitingCount();
  const { phase } = useSyncState();
  const online = useOnline();
  const session = useLocalSession();

  if (waiting === undefined) {
    return <span className="chip chip-idle" aria-hidden="true">…</span>;
  }

  // "Syncing" is shown only while entries are actually leaving the phone. A
  // quiet download on page open keeps saying "All synced", which is true.
  const syncing = phase === "syncing" && online && waiting > 0;
  const kind = syncing ? "syncing" : waiting > 0 ? "waiting" : "synced";
  const label =
    kind === "syncing"
      ? t("syncingCount", { count: waiting })
      : kind === "waiting"
        ? t("waiting", { count: waiting })
        : t("allSynced");
  const detail = !online
    ? t("noSignal")
    : session?.signedOut
      ? t("signedOut")
      : session?.lastSyncedAt
        ? t("lastSynced", { time: format.dateTime(new Date(session.lastSyncedAt), "time") })
        : "";

  return (
    <button
      type="button"
      className={`chip chip-${kind}`}
      data-testid="sync-chip"
      data-state={kind}
      data-waiting={waiting}
      onClick={() => void syncNow()}
      title={detail}
    >
      <span className="chip-icon" aria-hidden="true">
        {kind === "synced" ? (
          <svg viewBox="0 0 16 16" width="14" height="14"><path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : kind === "syncing" ? (
          <svg className="spin" viewBox="0 0 16 16" width="14" height="14"><path d="M8 1.8a6.2 6.2 0 1 1-6.2 6.2" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
        ) : (
          <svg viewBox="0 0 16 16" width="14" height="14"><rect x="4" y="1.5" width="8" height="13" rx="1.8" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M7 11.6h2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        )}
      </span>
      <span role="status" aria-live="polite">
        {label}
        {!online ? <span className="chip-sub"> · {t("noSignalShort")}</span> : null}
      </span>
    </button>
  );
}
