"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useOnline, usePendingForPond } from "@/lib/offline/hooks";
import { SYNCED_EVENT } from "@/lib/offline/sync-client";

/** Re-renders the server cards after this phone's entries reach the server. */
export function RefreshOnSync() {
  const router = useRouter();
  useEffect(() => {
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<{ sent: number }>).detail;
      if (detail?.sent > 0) router.refresh();
    };
    window.addEventListener(SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(SYNCED_EVENT, onSynced);
  }, [router]);
  return null;
}

/** With no signal the service worker shows the last copy of this page. Say so. */
export function StaleNotice({ loadedAt }: { loadedAt: string }) {
  const t = useTranslations("ponds");
  const format = useFormatter();
  const online = useOnline();
  if (online) return null;
  return (
    <p className="notice m-0" role="status" data-testid="stale-notice">
      {t("offlineCopy", { time: format.dateTime(new Date(loadedAt), "stamp") })}
    </p>
  );
}

export function LocalPending({ pondId }: { pondId: string }) {
  const t = useTranslations("sync");
  const count = usePendingForPond(pondId);
  if (!count) return null;
  return (
    <span className="tag tag-wait" data-testid="pond-pending">
      {t("onThisPhone", { count })}
    </span>
  );
}
