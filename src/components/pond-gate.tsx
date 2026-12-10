"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { METRIC_SPECS, type Metric } from "@/lib/domain/metrics";
import type { PondRow } from "@/lib/domain/types";
import { useOnline, usePondData, useSyncState, type PondData } from "@/lib/offline/hooks";
import { syncNow } from "@/lib/offline/sync-client";
import { OfflineLink } from "./offline-link";

export function useMetricFormat() {
  const format = useFormatter();
  return (metric: Metric, value: number) =>
    format.number(value, {
      minimumFractionDigits: METRIC_SPECS[metric].decimals,
      maximumFractionDigits: METRIC_SPECS[metric].decimals,
    });
}

export function usePondName() {
  const t = useTranslations("common");
  return (pond: PondRow) => (pond.name ? pond.name : t("pondNumbered", { n: pond.number }));
}

export function ScreenSkeleton() {
  const t = useTranslations("common");
  return (
    <div className="flex flex-col gap-4" role="status">
      <span className="sr-only">{t("loading")}</span>
      <div className="skel" style={{ height: 36, width: "60%" }} />
      <div className="skel" style={{ height: 56 }} />
      <div className="skel" style={{ height: 220 }} />
      <div className="skel" style={{ height: 120 }} />
    </div>
  );
}

type Loaded = PondData & { pond: PondRow };

/**
 * Every pond screen reads from the phone. This handles the states before
 * there is a pond to show: still opening IndexedDB, first download running,
 * no signal and nothing downloaded yet, or no such pond.
 */
export function PondGate({ pondId, children }: { pondId: string; children: (data: Loaded) => ReactNode }) {
  const t = useTranslations("pond");
  const data = usePondData(pondId);
  const online = useOnline();
  const { phase, lastFailure } = useSyncState();

  if (data === undefined) return <ScreenSkeleton />;
  if (data.pond) return <>{children({ ...data, pond: data.pond })}</>;

  if (!data.everSynced) {
    if (!online) {
      return (
        <div className="card flex flex-col gap-3" data-testid="pond-offline-empty">
          <h1 className="text-[24px]">{t("notOnPhoneTitle")}</h1>
          <p className="m-0 soft font-semibold">{t("notOnPhoneBody")}</p>
        </div>
      );
    }
    if (phase === "syncing" || lastFailure === null) return <ScreenSkeleton />;
    return (
      <div className="card flex flex-col gap-3" role="alert">
        <h1 className="text-[24px]">{t("downloadFailedTitle")}</h1>
        <p className="m-0 soft font-semibold">
          {lastFailure === "signed_out" ? t("downloadSignedOut") : t("downloadFailedBody")}
        </p>
        {lastFailure === "signed_out" ? (
          <OfflineLink href="/" className="btn btn-primary self-start">
            {t("goSignIn")}
          </OfflineLink>
        ) : (
          <button type="button" className="btn btn-primary self-start" onClick={() => void syncNow()}>
            {t("tryAgain")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="card flex flex-col gap-3" data-testid="pond-missing">
      <h1 className="text-[24px]">{t("missingTitle")}</h1>
      <p className="m-0 soft font-semibold">{t("missingBody")}</p>
      <OfflineLink href="/ponds" className="btn btn-primary self-start">
        {t("backToPonds")}
      </OfflineLink>
    </div>
  );
}
