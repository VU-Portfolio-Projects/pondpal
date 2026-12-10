"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useOnline, useWaitingCount } from "@/lib/offline/hooks";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useTranslations("errorPage");
  const online = useOnline();
  const waiting = useWaitingCount() ?? 0;

  useEffect(() => {
    // Keep the detail for whoever debugs it; show the farmer plain words.
    console.warn("PondPal screen error", error.digest ?? error.message);
  }, [error]);

  return (
    <main id="main" className="wrap wrap-narrow py-8 flex flex-col gap-4">
      <h1 className="text-[30px]">{t("title")}</h1>
      <p className="m-0 font-semibold soft">{online ? t("body") : t("bodyOffline")}</p>
      <p className="notice notice-ok m-0">{waiting > 0 ? t("safeCount", { count: waiting }) : t("safe")}</p>
      <div className="flex gap-3 flex-wrap">
        <button type="button" className="btn btn-primary" onClick={() => retry()}>
          {t("retry")}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            // A full page load on purpose: it starts the app again from the
            // saved copy instead of the state that just failed.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign(`/${document.documentElement.lang || "te"}/ponds`);
          }}
        >
          {t("ponds")}
        </button>
      </div>
    </main>
  );
}
