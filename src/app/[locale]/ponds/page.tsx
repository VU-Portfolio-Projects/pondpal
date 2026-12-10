import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AddPond } from "@/components/add-pond";
import { AppBar } from "@/components/app-bar";
import { CheckIcon, WarnIcon } from "@/components/icons";
import { OfflineLink } from "@/components/offline-link";
import { LocalPending, RefreshOnSync, StaleNotice } from "@/components/overview-live";
import { METRICS, METRIC_SPECS, rangeState } from "@/lib/domain/metrics";
import { dayToDate } from "@/lib/domain/time";
import type { PondRow } from "@/lib/domain/types";
import { getSession } from "@/lib/server/auth";
import { getFarm, getPondSummary, listPonds, type PondSummary } from "@/lib/server/data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ponds");
  return { title: t("title") };
}

export default function PondsPage() {
  return (
    <>
      <AppBar />
      <main id="main" className="wrap py-5 flex flex-col gap-5">
        <RefreshOnSync />
        {/* The bar and this frame are static. Farm data streams in below. */}
        <Suspense fallback={<OverviewSkeleton />}>
          <Overview />
        </Suspense>
      </main>
    </>
  );
}

function CardSkeleton() {
  return (
    <div className="card pond-card" aria-hidden="true">
      <div className="skel" style={{ height: 28, width: "55%" }} />
      <div className="skel" style={{ height: 54 }} />
      <div className="skel" style={{ height: 62 }} />
      <div className="skel" style={{ height: 56 }} />
    </div>
  );
}

async function OverviewSkeleton() {
  const t = await getTranslations("ponds");
  return (
    <div className="flex flex-col gap-5" role="status">
      <span className="sr-only">{t("loading")}</span>
      <div className="skel" style={{ height: 40, width: "70%" }} />
      <div className="grid gap-4 md:grid-cols-2">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </div>
  );
}

async function Overview() {
  const session = await getSession();
  const t = await getTranslations("ponds");
  if (!session) {
    return (
      <div className="card flex flex-col gap-3">
        <h1 className="text-[24px]">{t("signedOutTitle")}</h1>
        <p className="m-0 soft font-semibold">{t("signedOutBody")}</p>
        <OfflineLink href="/" className="btn btn-primary self-start">
          {t("signedOutAction")}
        </OfflineLink>
      </div>
    );
  }

  const now = new Date();
  const [farm, ponds] = await Promise.all([getFarm(session.farmId), listPonds(session.farmId)]);
  const format = await getFormatter();
  // One promise per pond, started together. Each card awaits only its own, so
  // the cards arrive one by one as their queries finish.
  const summaries = new Map(ponds.map((p) => [p.id, getPondSummary(p, now)]));
  const active = ponds.filter((p) => p.status === "active");
  const archived = ponds.filter((p) => p.status === "harvested");
  const owner = session.role === "owner";

  return (
    <>
      <StaleNotice loadedAt={now.toISOString()} />
      <div className="flex flex-col gap-1">
        <p className="m-0 soft font-bold">
          {farm?.name} · {farm?.village}
        </p>
        <h1 className="text-[clamp(26px,6vw,36px)]">
          {owner ? t("titleOwner") : t("titleTech", { name: session.name })}
        </h1>
        <p className="m-0 soft font-bold">{format.dateTime(now, "dayLong")}</p>
      </div>

      {active.length > 0 ? (
        <Suspense fallback={<div className="skel" style={{ height: 76 }} aria-hidden="true" />}>
          <FarmTotals all={Promise.all(active.map((p) => summaries.get(p.id)!))} />
        </Suspense>
      ) : null}

      {ponds.length === 0 ? (
        <div className="card flex flex-col gap-2" data-testid="no-ponds">
          <h2 className="text-[22px]">{t("emptyTitle")}</h2>
          <p className="m-0 soft font-semibold">{owner ? t("emptyOwner") : t("emptyTech")}</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 list-none p-0 m-0">
          {active.map((pond) => (
            <li key={pond.id} className="min-w-0">
              <Suspense fallback={<CardSkeleton />}>
                <PondCard summary={summaries.get(pond.id)!} owner={owner} />
              </Suspense>
            </li>
          ))}
        </ul>
      )}

      {owner ? <AddPond /> : null}

      {archived.length > 0 ? (
        <section aria-labelledby="archived" className="flex flex-col gap-3">
          <h2 id="archived" className="text-[22px]">
            {t("archivedTitle")}
          </h2>
          <p className="m-0 soft font-semibold">{t("archivedBody")}</p>
          <ul className="grid gap-4 md:grid-cols-2 list-none p-0 m-0">
            {archived.map((pond) => (
              <li key={pond.id} className="min-w-0">
                <Suspense fallback={<CardSkeleton />}>
                  <PondCard summary={summaries.get(pond.id)!} owner={owner} />
                </Suspense>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="m-0 soft font-semibold text-[15px]">{t("fcrNote")}</p>
    </>
  );
}

async function pondName(pond: PondRow) {
  const t = await getTranslations("common");
  return pond.name ? pond.name : t("pondNumbered", { n: pond.number });
}

async function FarmTotals({ all }: { all: Promise<PondSummary[]> }) {
  const list = await all;
  const t = await getTranslations("ponds");
  const format = await getFormatter();
  const alerts = list.reduce((n, s) => n + s.alerts.length, 0);
  const feedToday = list.reduce((n, s) => n + s.feedTodayKg, 0);
  const feedTotal = list.reduce((n, s) => n + s.feedTotalKg, 0);
  return (
    <div className="grid grid-cols-3 gap-2" data-testid="farm-totals">
      <div className="kpi">
        <small>{t("totals.feedToday")}</small>
        <b className="num">{t("kg", { value: format.number(feedToday, "whole") })}</b>
      </div>
      <div className="kpi">
        <small>{t("totals.feedCrop")}</small>
        <b className="num">{t("kg", { value: format.number(feedTotal, "whole") })}</b>
      </div>
      <div className="kpi" style={alerts > 0 ? { background: "var(--danger-tint)", color: "var(--danger-ink)" } : undefined}>
        <small style={alerts > 0 ? { color: "inherit" } : undefined}>{t("totals.alerts")}</small>
        <b className="num">{format.number(alerts, "whole")}</b>
      </div>
    </div>
  );
}

async function PondCard({ summary, owner }: { summary: Promise<PondSummary>; owner: boolean }) {
  const s = await summary;
  const { pond, latest } = s;
  const t = await getTranslations("ponds");
  const tc = await getTranslations("common");
  const tm = await getTranslations("metrics");
  const ta = await getTranslations("alerts");
  const format = await getFormatter();
  const name = await pondName(pond);
  const archived = pond.status === "harvested";

  return (
    <article
      className="card pond-card h-full"
      data-alert={s.alerts.length > 0}
      data-archived={archived}
      data-testid={`pond-card-${pond.id}`}
      aria-labelledby={`pond-${pond.id}`}
    >
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <h2 id={`pond-${pond.id}`} className="text-[24px]">
            {name}
          </h2>
          <p className="m-0 soft font-bold text-[15px]">
            {t("pondFacts", {
              acres: format.number(pond.areaAcres, { maximumFractionDigits: 1 }),
              seed: format.number(pond.seedCount, "whole"),
            })}
          </p>
        </div>
        {archived ? (
          <span className="tag tag-plain">
            {t("harvestedOn", { date: pond.harvestedOn ? format.dateTime(dayToDate(pond.harvestedOn), "day") : "" })}
          </span>
        ) : (
          <span className="tag tag-mud num">{tc("dayOfCulture", { doc: s.doc })}</span>
        )}
      </div>

      {s.alerts.map((a) => (
        <p key={a.metric} className="alert m-0" data-testid="pond-alert">
          <WarnIcon />
          <span>
            <b>{ta(`${a.state}.title`, { metric: tm(`${a.metric}.name`) })}</b>{" "}
            {ta(`${a.state}.body`, {
              value: format.number(a.value, { minimumFractionDigits: METRIC_SPECS[a.metric].decimals, maximumFractionDigits: METRIC_SPECS[a.metric].decimals }),
              limit: format.number(a.limit, { minimumFractionDigits: METRIC_SPECS[a.metric].decimals, maximumFractionDigits: METRIC_SPECS[a.metric].decimals }),
              unit: tm(`${a.metric}.unit`),
              when: `${format.dateTime(dayToDate(a.day), "day")}, ${tc(`slot.${a.slot}`)}`,
            })}
          </span>
        </p>
      ))}

      {latest ? (
        <div>
          <p className="m-0 mb-1 soft font-bold text-[14.5px]">
            {t("latest", {
              when: `${format.dateTime(dayToDate(latest.day), "day")}, ${tc(`slot.${latest.slot}`)}`,
            })}
          </p>
          <dl className="grid grid-cols-5 gap-1 m-0">
            {METRICS.map((m) => {
              const field = latest.values[m];
              const bad = field ? rangeState(field.value, s.bounds[m]) !== "ok" : false;
              return (
                <div key={m} className="min-w-0">
                  <dt className="soft font-bold text-[13px] leading-tight">{tm(`${m}.short`)}</dt>
                  <dd className={`m-0 num font-extrabold text-[19px] ${bad && !archived ? "bad" : ""}`}>
                    {field
                      ? format.number(field.value, { minimumFractionDigits: METRIC_SPECS[m].decimals, maximumFractionDigits: METRIC_SPECS[m].decimals })
                      : "–"}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ) : (
        <p className="notice notice-plain m-0">{t("noReadings")}</p>
      )}

      <div className="grid grid-cols-3 gap-2">
        <div className="kpi">
          <small>{t("feedSoFar")}</small>
          <b className="num">{t("kg", { value: format.number(s.feedTotalKg, "whole") })}</b>
        </div>
        <div className="kpi">
          <small>{s.fcrIsActual ? t("fcrActual") : t("fcrEst")}</small>
          <b className="num">{s.fcr === null ? "–" : format.number(s.fcr, "two")}</b>
        </div>
        <div className="kpi">
          <small>{t("trays")}</small>
          <b className="num">
            {s.traysChecked > 0 ? t("traysValue", { empty: s.traysEmpty, total: s.traysChecked }) : "–"}
          </b>
        </div>
      </div>

      {!archived ? (
        <div className="flex gap-2 flex-wrap items-center">
          <span className={`tag ${s.doneToday.am ? "tag-ok" : "tag-plain"}`}>
            {s.doneToday.am ? <CheckIcon size={14} /> : null}
            {s.doneToday.am ? t("doneAm") : t("dueAm")}
          </span>
          <span className={`tag ${s.doneToday.pm ? "tag-ok" : "tag-plain"}`}>
            {s.doneToday.pm ? <CheckIcon size={14} /> : null}
            {s.doneToday.pm ? t("donePm") : t("duePm")}
          </span>
          <LocalPending pondId={pond.id} />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 mt-auto">
        {archived ? (
          <OfflineLink href={`/ponds/${pond.id}`} className="btn btn-small col-span-2">
            {t("openHistory")}
          </OfflineLink>
        ) : (
          <>
            <OfflineLink href={`/ponds/${pond.id}/log`} className="btn btn-primary btn-small" data-testid={`log-${pond.id}`}>
              {t("log")}
            </OfflineLink>
            <OfflineLink href={`/ponds/${pond.id}`} className="btn btn-small" data-testid={`trend-${pond.id}`}>
              {owner ? t("trendOwner") : t("trend")}
            </OfflineLink>
          </>
        )}
      </div>
    </article>
  );
}
