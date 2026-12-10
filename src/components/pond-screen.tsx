"use client";

import { useFormatter, useTranslations } from "next-intl";
import { use, useMemo, useState } from "react";
import { alertsFor } from "@/lib/domain/alerts";
import { actualFcr, estimatedFcr } from "@/lib/domain/fcr";
import { changedFields, type SlotReading } from "@/lib/domain/merge";
import { METRICS, rangeState, type Metric } from "@/lib/domain/metrics";
import { addDays, dayOfCulture, dayToDate, farmDay, farmInstant } from "@/lib/domain/time";
import type { PondRow } from "@/lib/domain/types";
import { boundsFrom, useLocalSession, useSlots, type PondData } from "@/lib/offline/hooks";
import { useExtras } from "./extras";
import { FeedChart, type FeedBar } from "./feed-chart";
import { Harvest } from "./harvest";
import { BackIcon, WarnIcon } from "./icons";
import { LimitsEditor } from "./limits-editor";
import { OfflineLink } from "./offline-link";
import { PondGate, useMetricFormat, usePondName } from "./pond-gate";
import { TrendChart, type TrendPoint } from "./trend-chart";

const RANGES = [14, 30, 60] as const;
type Range = (typeof RANGES)[number];

export function PondScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PondGate pondId={decodeURIComponent(id)}>{(data) => <PondView data={data} />}</PondGate>;
}

function PondView({ data }: { data: PondData & { pond: PondRow } }) {
  const { pond, limits, readings, feeds } = data;
  const t = useTranslations("pond");
  const tc = useTranslations("common");
  const tm = useTranslations("metrics");
  const ta = useTranslations("alerts");
  const ts = useTranslations("sync");
  const format = useFormatter();
  const fmt = useMetricFormat();
  const pondName = usePondName();
  const session = useLocalSession();
  const { englishMetricNames } = useExtras();
  const [metric, setMetric] = useState<Metric>("do");
  const [range, setRange] = useState<Range>(14);
  const [historyDays, setHistoryDays] = useState(7);

  const slots = useSlots(readings);
  const bounds = useMemo(() => boundsFrom(limits), [limits]);
  const pendingIds = useMemo(() => new Set(readings.filter((r) => r.synced === 0).map((r) => r.clientId)), [readings]);

  const archived = pond.status === "harvested";
  const latest = slots[slots.length - 1];
  // A harvested pond's story ends on its harvest day; a live pond's ends today.
  const endDay = archived && pond.harvestedOn ? pond.harvestedOn : latest && latest.day > farmDay(new Date()) ? latest.day : farmDay(new Date());
  const doc = dayOfCulture(pond.stockedOn, endDay);
  const alerts = archived ? [] : alertsFor(latest, bounds);
  const owner = session?.me?.role === "owner";
  const name = pondName(pond);

  const fromDay = addDays(endDay, -(range - 1));
  const from = farmInstant(fromDay, 0).getTime();
  const to = farmInstant(endDay, 23, 59).getTime();
  const slotLabel = (s: SlotReading) => `${format.dateTime(dayToDate(s.day), "day")}, ${tc(`slot.${s.slot}`)}`;

  const points: TrendPoint[] = useMemo(
    () =>
      slots
        .filter((s) => s.day >= fromDay && s.day <= endDay && s.values[metric])
        .map((s) => {
          const field = s.values[metric]!;
          return {
            t: new Date(s.firstAt).getTime(),
            value: field.value,
            out: rangeState(field.value, bounds[metric]) !== "ok",
            pending: s.entryIds.some((e) => pendingIds.has(e)),
            label: `${format.dateTime(dayToDate(s.day), "day")}, ${tc(`slot.${s.slot}`)}`,
          };
        }),
    [slots, fromDay, endDay, metric, bounds, pendingIds, format, tc],
  );

  const feedTotal = feeds.reduce((n, f) => n + f.kg, 0);
  const real = actualFcr(feedTotal, pond.harvestKg);
  const fcr = real ?? estimatedFcr(feedTotal, pond.seedCount, doc);
  const lastFeedDay = feeds.reduce((d, f) => (f.day > d ? f.day : d), "");
  const lastDayFeeds = feeds.filter((f) => f.day === lastFeedDay);

  const bars: FeedBar[] = useMemo(() => {
    const perDay = new Map<string, number>();
    for (const f of feeds) perDay.set(f.day, (perDay.get(f.day) ?? 0) + f.kg);
    const out: FeedBar[] = [];
    for (let i = range - 1; i >= 0; i--) {
      const day = addDays(endDay, -i);
      out.push({ day, kg: perDay.get(day) ?? 0, label: format.dateTime(dayToDate(day), "day") });
    }
    return out;
  }, [feeds, range, endDay, format]);

  const historyGroups = useMemo(() => {
    const days = [...new Set([...slots.map((s) => s.day), ...feeds.map((f) => f.day)])].sort().reverse();
    return days.slice(0, historyDays).map((day) => ({
      day,
      slots: slots.filter((s) => s.day === day),
      feeds: feeds.filter((f) => f.day === day),
    }));
  }, [slots, feeds, historyDays]);
  const totalDays = useMemo(() => new Set([...slots.map((s) => s.day), ...feeds.map((f) => f.day)]).size, [slots, feeds]);

  const b = bounds[metric];
  const latestField = latest?.values[metric];
  const pendingCount = pendingIds.size + feeds.filter((f) => f.synced === 0).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <OfflineLink href="/ponds" className="inline-flex items-center gap-1 font-extrabold text-teal-deep no-underline min-h-[44px] self-start">
          <BackIcon />
          {t("allPonds")}
        </OfflineLink>
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <h1 className="text-[clamp(28px,7vw,38px)]" data-testid="pond-title">
            {name}
          </h1>
          {archived ? (
            <span className="tag tag-plain">{t("archivedTag")}</span>
          ) : (
            <span className="tag tag-mud num">{tc("dayOfCulture", { doc })}</span>
          )}
        </div>
        <p className="m-0 soft font-bold">
          {t("facts", {
            acres: format.number(pond.areaAcres, { maximumFractionDigits: 1 }),
            seed: format.number(pond.seedCount, "whole"),
            date: format.dateTime(dayToDate(pond.stockedOn), "day"),
          })}
        </p>
        {pendingCount > 0 ? (
          <span className="tag tag-wait self-start" data-testid="pond-pending">
            {ts("onThisPhone", { count: pendingCount })}
          </span>
        ) : null}
      </div>

      {archived ? (
        <p className="notice notice-plain m-0" data-testid="archived-note">
          {t("archivedNote", {
            date: pond.harvestedOn ? format.dateTime(dayToDate(pond.harvestedOn), "dayLong") : "",
            kg: format.number(pond.harvestKg ?? 0, "whole"),
          })}
        </p>
      ) : null}

      {alerts.map((a) => (
        <p key={a.metric} className="alert m-0" role="status" data-testid="pond-alert" data-metric={a.metric}>
          <WarnIcon />
          <span>
            <b>{ta(`${a.state}.title`, { metric: tm(`${a.metric}.name`) })}</b>{" "}
            {ta(`${a.state}.body`, {
              value: fmt(a.metric, a.value),
              limit: fmt(a.metric, a.limit),
              unit: tm(`${a.metric}.unit`),
              when: `${format.dateTime(dayToDate(a.day), "day")}, ${tc(`slot.${a.slot}`)}`,
            })}
          </span>
        </p>
      ))}

      {!archived ? (
        <OfflineLink href={`/ponds/${pond.id}/log`} className="btn btn-primary btn-block" data-testid="log-cta">
          {t("log")}
        </OfflineLink>
      ) : null}

      <section className="card flex flex-col gap-3" aria-labelledby="trend-title">
        <h2 id="trend-title" className="text-[22px]">
          {t("trendTitle")}
        </h2>
        <div className="seg" role="group" aria-label={t("pickMetric")}>
          {METRICS.map((m) => (
            <button key={m} type="button" className="seg-btn" aria-pressed={metric === m} data-testid={`metric-${m}`} onClick={() => setMetric(m)}>
              {tm(`${m}.short`)}
            </button>
          ))}
        </div>

        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <b className="text-[19px]">{tm(`${metric}.name`)}</b>
            <span className="label-sub">
              {englishMetricNames ? `${englishMetricNames[metric]}, ` : ""}
              {tm(`${metric}.unit`)}
            </span>
          </div>
          {latestField ? (
            <div className="text-right">
              <span className={`num font-extrabold text-[30px] leading-none ${!archived && rangeState(latestField.value, b) !== "ok" ? "bad" : ""}`} data-testid="latest-value">
                {fmt(metric, latestField.value)}
              </span>
              <span className="label-sub">{latest ? slotLabel(latest) : ""}</span>
            </div>
          ) : null}
        </div>

        {points.length === 0 ? (
          <p className="notice notice-plain m-0" data-testid="trend-empty">
            {slots.length === 0 ? t("noReadings") : t("noReadingsInRange", { days: range })}
          </p>
        ) : (
          <TrendChart
            testId={`chart-${metric}`}
            title={t("chartTitle", { metric: tm(`${metric}.name`), days: range })}
            points={points}
            bounds={b}
            from={from}
            to={to}
            formatValue={(v) => fmt(metric, v)}
            formatDay={(ms) => format.dateTime(new Date(ms), "day")}
            summary={latestField && latest ? t("chartSummary", { value: fmt(metric, latestField.value), unit: tm(`${metric}.unit`), when: slotLabel(latest) }) : ""}
            outLabel={t("outsideLimit")}
            pendingLabel={ts("savedOnPhone")}
          />
        )}

        <p className="m-0 soft font-semibold text-[15px]" data-testid="chart-caption">
          {b.min !== null && b.max !== null
            ? t("bandBoth", { min: fmt(metric, b.min), max: fmt(metric, b.max), unit: tm(`${metric}.unit`) })
            : b.min !== null
              ? t("bandMin", { min: fmt(metric, b.min), unit: tm(`${metric}.unit`) })
              : b.max !== null
                ? t("bandMax", { max: fmt(metric, b.max), unit: tm(`${metric}.unit`) })
                : t("bandNone")}
        </p>

        <div className="seg" role="group" aria-label={t("pickRange")}>
          {RANGES.map((r) => (
            <button key={r} type="button" className="seg-btn" aria-pressed={range === r} data-testid={`range-${r}`} onClick={() => setRange(r)}>
              {t("days", { days: r })}
            </button>
          ))}
        </div>
      </section>

      <section className="card flex flex-col gap-3" aria-labelledby="feed-title">
        <h2 id="feed-title" className="text-[22px]">
          {t("feedTitle")}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          <div className="kpi">
            <small>{t("feedSoFar")}</small>
            <b className="num" data-testid="feed-total">{t("kg", { value: format.number(feedTotal, "whole") })}</b>
          </div>
          <div className="kpi">
            <small>{real !== null ? t("fcrActual") : t("fcrEst")}</small>
            <b className="num">{fcr === null ? "–" : format.number(fcr, "two")}</b>
          </div>
          <div className="kpi">
            <small>{t("trays")}</small>
            <b className="num">
              {lastDayFeeds.length > 0
                ? t("traysValue", { empty: lastDayFeeds.filter((f) => f.trayResult === "empty").length, total: lastDayFeeds.length })
                : "–"}
            </b>
          </div>
        </div>
        {feeds.length === 0 ? (
          <p className="notice notice-plain m-0">{t("noFeed")}</p>
        ) : (
          <FeedChart
            bars={bars}
            title={t("feedChartTitle", { days: range })}
            formatKg={(kg) => t("kg", { value: format.number(kg, { maximumFractionDigits: 1 }) })}
            firstLabel={bars[0]?.label ?? ""}
            lastLabel={bars[bars.length - 1]?.label ?? ""}
          />
        )}
        <p className="m-0 soft font-semibold text-[15px]">{real !== null ? t("fcrActualNote") : t("fcrNote")}</p>
      </section>

      <section className="card flex flex-col gap-3" aria-labelledby="history-title">
        <h2 id="history-title" className="text-[22px]">
          {t("historyTitle")}
        </h2>
        {historyGroups.length === 0 ? (
          <p className="notice notice-plain m-0">{t("noReadings")}</p>
        ) : (
          <div className="scroll-x">
            <table className="history num" data-testid="history">
              <thead>
                <tr>
                  <th scope="col">{t("when")}</th>
                  {METRICS.map((m) => (
                    <th key={m} scope="col">
                      {tm(`${m}.short`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {historyGroups.map((group) => (
                  <HistoryDay key={group.day} group={group} bounds={bounds} pendingIds={pendingIds} archived={archived} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalDays > historyDays ? (
          <button type="button" className="btn btn-small self-start" onClick={() => setHistoryDays((d) => d + 14)} data-testid="history-more">
            {t("showMore")}
          </button>
        ) : null}
      </section>

      <LimitsEditor key={limits.map((l) => l.updatedAt).join()} pondId={pond.id} bounds={bounds} rows={limits} canEdit={owner && !archived} />

      {owner && !archived ? <Harvest pondId={pond.id} pondName={name} /> : null}
    </div>
  );
}

function HistoryDay({
  group,
  bounds,
  pendingIds,
  archived,
}: {
  group: { day: string; slots: SlotReading[]; feeds: PondData["feeds"] };
  bounds: ReturnType<typeof boundsFrom>;
  pendingIds: Set<string>;
  archived: boolean;
}) {
  const t = useTranslations("pond");
  const tc = useTranslations("common");
  const tm = useTranslations("metrics");
  const ts = useTranslations("sync");
  const format = useFormatter();
  const fmt = useMetricFormat();
  const feedKg = group.feeds.reduce((n, f) => n + f.kg, 0);
  const feedPending = group.feeds.some((f) => f.synced === 0);

  return (
    <>
      {group.slots.map((s) => {
        const changes = changedFields(s);
        const pending = s.entryIds.some((e) => pendingIds.has(e));
        return (
          <tr key={`${s.day}-${s.slot}`} data-testid={`history-${s.day}-${s.slot}`} data-pending={pending}>
            <th scope="row" style={{ whiteSpace: "normal", color: "var(--ink)", fontSize: 15 }}>
              {format.dateTime(dayToDate(s.day), "day")}
              <span className="label-sub">
                {tc(`slot.${s.slot}`)} · {s.values.do?.byName ?? s.values.ph?.byName ?? ""}
              </span>
              {pending ? <span className="tag tag-wait mt-1">{ts("savedOnPhone")}</span> : null}
              {changes.map(({ metric, field }) => (
                <span key={metric} className="label-sub" style={{ color: "var(--mud-ink)", fontWeight: 800 }} data-testid="changed-by">
                  {t("changedBy", {
                    metric: tm(`${metric}.short`),
                    name: field.byName,
                    time: format.dateTime(new Date(field.at), "time"),
                  })}
                </span>
              ))}
            </th>
            {METRICS.map((m) => {
              const field = s.values[m];
              const bad = field ? rangeState(field.value, bounds[m]) !== "ok" : false;
              return (
                <td key={m} className={bad && !archived ? "bad" : ""}>
                  {field ? fmt(m, field.value) : "–"}
                  {field?.changed ? <span aria-hidden="true">*</span> : null}
                </td>
              );
            })}
          </tr>
        );
      })}
      {group.feeds.length > 0 ? (
        <tr data-testid={`history-${group.day}-feed`}>
          <th scope="row" colSpan={6} style={{ whiteSpace: "normal", color: "var(--mud-ink)", fontSize: 15 }}>
            {group.slots.length === 0 ? `${format.dateTime(dayToDate(group.day), "day")} · ` : ""}
            {t("feedLine", {
              meals: group.feeds.length,
              kg: format.number(feedKg, { maximumFractionDigits: 1 }),
              empty: group.feeds.filter((f) => f.trayResult === "empty").length,
            })}
            {feedPending ? <span className="tag tag-wait ml-2">{ts("savedOnPhone")}</span> : null}
          </th>
        </tr>
      ) : null}
    </>
  );
}
