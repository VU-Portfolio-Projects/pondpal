import { describe, expect, it } from "vitest";
import { alertsFor } from "@/lib/domain/alerts";
import { actualFcr, estimatedFcr } from "@/lib/domain/fcr";
import { changedFields, foldReadings, foldSlot } from "@/lib/domain/merge";
import { METRIC_SPECS, rangeState, roundTo } from "@/lib/domain/metrics";
import { limitsInputSchema, readingInputSchema, syncRequestSchema } from "@/lib/domain/schemas";
import { addDays, dayOfCulture, farmDay, farmInstant, slotFor } from "@/lib/domain/time";
import type { ReadingEntry } from "@/lib/domain/types";

function entry(over: Partial<ReadingEntry>): ReadingEntry {
  return {
    clientId: "a",
    pondId: "pond-1",
    day: "2026-12-10",
    slot: "am",
    do: 5,
    ph: 8,
    salinity: 14,
    temp: 28,
    ammonia: 0.1,
    touched: ["do", "ph", "salinity", "temp", "ammonia"],
    recordedAt: "2026-12-10T00:40:00.000Z",
    recordedBy: "ravi",
    recordedByName: "Ravi",
    ...over,
  };
}

describe("farm time", () => {
  it("uses the India day, not the UTC day", () => {
    // 20:00 UTC on the 9th is 01:30 on the 10th in India.
    expect(farmDay("2026-12-09T20:00:00Z")).toBe("2026-12-10");
    expect(slotFor("2026-12-09T20:00:00Z")).toBe("am");
    expect(slotFor("2026-12-10T08:00:00Z")).toBe("pm");
  });
  it("round-trips a farm wall clock time", () => {
    expect(farmDay(farmInstant("2026-12-10", 6, 10))).toBe("2026-12-10");
    expect(farmInstant("2026-12-10", 6).toISOString()).toBe("2026-12-10T00:30:00.000Z");
  });
  it("counts stocking day as day 1", () => {
    expect(dayOfCulture("2026-12-10", "2026-12-10")).toBe(1);
    expect(dayOfCulture("2026-10-10", "2026-12-10")).toBe(62);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("limits", () => {
  it("compares a value with the farm's bounds", () => {
    expect(rangeState(3.9, { min: 4, max: null })).toBe("low");
    expect(rangeState(4, { min: 4, max: null })).toBe("ok");
    expect(rangeState(8.6, { min: 7.5, max: 8.5 })).toBe("high");
    expect(rangeState(1, undefined)).toBe("ok");
  });
  it("steps without floating point dust", () => {
    expect(roundTo(3.9 + 0.1, METRIC_SPECS.do.decimals)).toBe(4);
    expect(roundTo(0.1 + 0.05, 2)).toBe(0.15);
  });
});

describe("two technicians, one slot: last write per field", () => {
  it("keeps both corrections when they touch different fields", () => {
    const first = entry({ clientId: "a" });
    const raviFixesPh = entry({
      clientId: "b",
      do: null, salinity: null, temp: null, ammonia: null,
      ph: 8.3, touched: ["ph"],
      recordedAt: "2026-12-10T01:00:00.000Z",
    });
    const sureshFixesDo = entry({
      clientId: "c",
      ph: null, salinity: null, temp: null, ammonia: null,
      do: 4.2, touched: ["do"],
      recordedAt: "2026-12-10T01:05:00.000Z",
      recordedBy: "suresh", recordedByName: "Suresh",
    });
    // Arrival order at the server must not matter.
    for (const order of [[first, raviFixesPh, sureshFixesDo], [sureshFixesDo, first, raviFixesPh]]) {
      const slot = foldSlot(order);
      expect(slot.values.ph?.value).toBe(8.3);
      expect(slot.values.do?.value).toBe(4.2);
      expect(slot.values.do?.byName).toBe("Suresh");
      expect(slot.values.salinity?.value).toBe(14);
      expect(changedFields(slot).map((c) => c.metric).sort()).toEqual(["do", "ph"]);
      expect(slot.firstAt).toBe(first.recordedAt);
    }
  });

  it("does not let an untouched prefilled value overwrite a measured one", () => {
    // Both phones were offline and both saved a full first reading. Ravi
    // measured oxygen; Suresh, later, only changed pH and left oxygen as prefilled.
    const ravi = entry({ clientId: "a", do: 3.9, touched: ["do"] });
    const suresh = entry({
      clientId: "b", do: 5.1, ph: 8.4, touched: ["ph"],
      recordedAt: "2026-12-10T02:00:00.000Z", recordedBy: "suresh", recordedByName: "Suresh",
    });
    const slot = foldSlot([ravi, suresh]);
    expect(slot.values.do?.value).toBe(3.9);
    expect(slot.values.do?.byName).toBe("Ravi");
    expect(slot.values.ph?.value).toBe(8.4);
  });

  it("when the same field is changed twice, the later change wins", () => {
    const a = entry({ clientId: "a" });
    const b = entry({ clientId: "b", do: 4.4, touched: ["do"], recordedAt: "2026-12-10T01:00:00.000Z" });
    const c = entry({ clientId: "c", do: 4.1, touched: ["do"], recordedAt: "2026-12-10T03:00:00.000Z", recordedByName: "Suresh" });
    expect(foldSlot([c, a, b]).values.do?.value).toBe(4.1);
  });

  it("a single save has no changed-by note", () => {
    expect(changedFields(foldSlot([entry({})]))).toEqual([]);
  });

  it("groups by pond, day and slot, oldest first", () => {
    const slots = foldReadings([
      entry({ clientId: "3", day: "2026-12-10", slot: "pm" }),
      entry({ clientId: "1", day: "2026-12-09", slot: "pm" }),
      entry({ clientId: "2", day: "2026-12-10", slot: "am" }),
    ]);
    expect(slots.map((s) => `${s.day}${s.slot}`)).toEqual(["2026-12-09pm", "2026-12-10am", "2026-12-10pm"]);
  });
});

describe("alerts", () => {
  it("reports a crossing of the farm's own limit and nothing else", () => {
    const slot = foldSlot([entry({ do: 3.9, ph: 8.6 })]);
    const alerts = alertsFor(slot, { do: { min: 4, max: null }, ph: { min: 7.5, max: 8.5 }, temp: { min: 26, max: 32 } });
    expect(alerts).toEqual([
      expect.objectContaining({ metric: "do", state: "low", value: 3.9, limit: 4 }),
      expect.objectContaining({ metric: "ph", state: "high", value: 8.6, limit: 8.5 }),
    ]);
    expect(alertsFor(undefined, {})).toEqual([]);
  });
});

describe("FCR", () => {
  it("is feed over estimated biomass, and silent while too early to mean anything", () => {
    expect(estimatedFcr(100, 200_000, 10)).toBeNull();
    expect(estimatedFcr(0, 200_000, 60)).toBeNull();
    const fcr = estimatedFcr(1700, 200_000, 60);
    expect(fcr).toBeGreaterThan(0.8);
    expect(fcr).toBeLessThan(2);
  });
  it("uses the harvested weight once there is one", () => {
    expect(actualFcr(3000, 2000)).toBe(1.5);
    expect(actualFcr(3000, null)).toBeNull();
  });
});

describe("validation", () => {
  const good = {
    clientId: "3f2b8a52-0f5c-4f0e-9d2a-2f6f1c1e7a11",
    pondId: "pond-3", slot: "am", do: 3.9, ph: 7.9, salinity: 12, temp: 28, ammonia: 0.1,
    touched: ["do"], recordedAt: "2026-12-10T01:00:00.000Z",
  };
  it("accepts a normal reading", () => {
    expect(readingInputSchema.safeParse(good).success).toBe(true);
  });
  it("rejects values no meter can show, bad ids and bad slots", () => {
    expect(readingInputSchema.safeParse({ ...good, ph: 19 }).success).toBe(false);
    expect(readingInputSchema.safeParse({ ...good, clientId: "1" }).success).toBe(false);
    expect(readingInputSchema.safeParse({ ...good, slot: "noon" }).success).toBe(false);
    expect(readingInputSchema.safeParse({ ...good, touched: ["feed"] }).success).toBe(false);
  });
  it("caps a sync batch", () => {
    const many = Array.from({ length: 51 }, () => good);
    expect(syncRequestSchema.safeParse({ cursor: { epoch: null, readings: 0, feeds: 0 }, readings: many, feeds: [] }).success).toBe(false);
  });
  it("rejects limits where the lowest is not under the highest", () => {
    expect(limitsInputSchema.safeParse({ pondId: "p", limits: [{ metric: "ph", min: 8.5, max: 7.5 }] }).success).toBe(false);
    expect(limitsInputSchema.safeParse({ pondId: "p", limits: [{ metric: "ph", min: 7.5, max: 8.5 }] }).success).toBe(true);
    expect(limitsInputSchema.safeParse({ pondId: "p", limits: [{ metric: "do", min: 4, max: null }] }).success).toBe(true);
  });
});
