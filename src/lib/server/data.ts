import { and, asc, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { isMetric, type Bounds, type Metric } from "../domain/metrics";
import { foldReadings, type SlotReading } from "../domain/merge";
import { alertsFor, type Alert } from "../domain/alerts";
import { actualFcr, estimatedFcr } from "../domain/fcr";
import { addDays, dayOfCulture, farmDay } from "../domain/time";
import type { FeedEntry, LimitRow, PondRow, ReadingEntry } from "../domain/types";
import { db, schema } from "./db";

type ReadingRecord = typeof schema.readings.$inferSelect;
type FeedRecord = typeof schema.feeds.$inferSelect;
type PondRecord = typeof schema.ponds.$inferSelect;
type LimitRecord = typeof schema.limits.$inferSelect;

export function toReadingEntry(r: ReadingRecord): ReadingEntry {
  return {
    clientId: r.clientId,
    pondId: r.pondId,
    day: r.day,
    slot: r.slot,
    do: r.do,
    ph: r.ph,
    salinity: r.salinity,
    temp: r.temp,
    ammonia: r.ammonia,
    touched: (r.touched ?? []).filter(isMetric),
    recordedAt: r.recordedAt.toISOString(),
    recordedBy: r.recordedBy,
    recordedByName: r.recordedByName,
  };
}

export function toFeedEntry(f: FeedRecord): FeedEntry {
  return {
    clientId: f.clientId,
    pondId: f.pondId,
    day: f.day,
    meal: f.meal,
    kg: f.kg,
    trayResult: f.trayResult,
    recordedAt: f.recordedAt.toISOString(),
    recordedBy: f.recordedBy,
    recordedByName: f.recordedByName,
  };
}

export function toPondRow(p: PondRecord): PondRow {
  return {
    id: p.id,
    number: p.number,
    name: p.name,
    areaAcres: p.areaAcres,
    stockedOn: p.stockedOn,
    seedCount: p.seedCount,
    status: p.status,
    harvestedOn: p.harvestedOn,
    harvestKg: p.harvestKg,
    updatedAt: p.updatedAt.toISOString(),
    updatedBy: p.updatedBy,
  };
}

export function toLimitRow(l: LimitRecord): LimitRow | null {
  if (!isMetric(l.metric)) return null;
  return {
    pondId: l.pondId,
    metric: l.metric,
    min: l.min,
    max: l.max,
    updatedAt: l.updatedAt.toISOString(),
    updatedBy: l.updatedBy,
  };
}

export async function getFarm(farmId: string) {
  const [farm] = await db().select().from(schema.farms).where(eq(schema.farms.id, farmId));
  return farm ?? null;
}

export async function listPonds(farmId: string): Promise<PondRow[]> {
  const rows = await db()
    .select()
    .from(schema.ponds)
    .where(eq(schema.ponds.farmId, farmId))
    .orderBy(asc(schema.ponds.number));
  return rows.map(toPondRow);
}

export async function listLimits(pondIds: string[]): Promise<LimitRow[]> {
  if (pondIds.length === 0) return [];
  const rows = await db().select().from(schema.limits).where(inArray(schema.limits.pondId, pondIds));
  return rows.map(toLimitRow).filter((l): l is LimitRow => l !== null);
}

export interface PondSummary {
  pond: PondRow;
  doc: number;
  latest: SlotReading | null;
  bounds: Partial<Record<Metric, Bounds>>;
  alerts: Alert[];
  feedTotalKg: number;
  feedTodayKg: number;
  fcr: number | null;
  fcrIsActual: boolean;
  traysEmpty: number;
  traysChecked: number;
  doneToday: { am: boolean; pm: boolean };
}

/** Everything one pond card on the owner overview shows. One pond, one query set. */
export async function getPondSummary(pond: PondRow, now: Date): Promise<PondSummary> {
  const today = farmDay(now);
  const endDay = pond.status === "harvested" && pond.harvestedOn ? pond.harvestedOn : today;

  const [recent, limitRows, totals, lastFeeds] = await Promise.all([
    db()
      .select()
      .from(schema.readings)
      .where(and(eq(schema.readings.pondId, pond.id), gte(schema.readings.day, addDays(endDay, -3))))
      .orderBy(desc(schema.readings.recordedAt)),
    listLimits([pond.id]),
    db()
      .select({
        total: sql<number>`coalesce(sum(${schema.feeds.kg}), 0)::float8`,
        today: sql<number>`coalesce(sum(${schema.feeds.kg}) filter (where ${schema.feeds.day} = ${today}), 0)::float8`,
      })
      .from(schema.feeds)
      .where(eq(schema.feeds.pondId, pond.id)),
    db()
      .select()
      .from(schema.feeds)
      .where(eq(schema.feeds.pondId, pond.id))
      .orderBy(desc(schema.feeds.day), desc(schema.feeds.meal))
      .limit(8),
  ]);

  const slots = foldReadings(recent.map(toReadingEntry));
  const latest = slots[slots.length - 1] ?? null;
  const bounds: Partial<Record<Metric, Bounds>> = {};
  for (const l of limitRows) bounds[l.metric] = { min: l.min, max: l.max };

  const feedTotalKg = totals[0]?.total ?? 0;
  const doc = dayOfCulture(pond.stockedOn, endDay);
  const real = actualFcr(feedTotalKg, pond.harvestKg);
  const lastFeedDay = lastFeeds[0]?.day;
  const lastDayFeeds = lastFeeds.filter((f) => f.day === lastFeedDay);

  return {
    pond,
    doc,
    latest,
    bounds,
    alerts: pond.status === "active" ? alertsFor(latest ?? undefined, bounds) : [],
    feedTotalKg,
    feedTodayKg: totals[0]?.today ?? 0,
    fcr: real ?? estimatedFcr(feedTotalKg, pond.seedCount, doc),
    fcrIsActual: real !== null,
    traysEmpty: lastDayFeeds.filter((f) => f.trayResult === "empty").length,
    traysChecked: lastDayFeeds.length,
    doneToday: {
      am: slots.some((s) => s.day === today && s.slot === "am"),
      pm: slots.some((s) => s.day === today && s.slot === "pm"),
    },
  };
}

export async function readingsAfter(pondIds: string[], cursor: number) {
  if (pondIds.length === 0) return [];
  return db()
    .select()
    .from(schema.readings)
    .where(and(inArray(schema.readings.pondId, pondIds), gt(schema.readings.id, cursor)))
    .orderBy(asc(schema.readings.id));
}

export async function feedsAfter(pondIds: string[], cursor: number) {
  if (pondIds.length === 0) return [];
  return db()
    .select()
    .from(schema.feeds)
    .where(and(inArray(schema.feeds.pondId, pondIds), gt(schema.feeds.id, cursor)))
    .orderBy(asc(schema.feeds.id));
}
