import { describe, expect, it } from "vitest";
import { alertsFor } from "@/lib/domain/alerts";
import { foldReadings } from "@/lib/domain/merge";
import { farmDay } from "@/lib/domain/time";
import { toReadingEntry } from "@/lib/server/data";
import { buildDemoData } from "@/lib/server/seed";

const now = new Date("2026-12-10T10:00:00Z");
const data = buildDemoData(now);

function slotsFor(pondId: string) {
  const rows = data.readings
    .filter((r) => r.pondId === pondId)
    .map((r, i) =>
      toReadingEntry({
        id: i, syncedAt: new Date(), do: null, ph: null, salinity: null, temp: null, ammonia: null, touched: [],
        ...r,
        recordedAt: r.recordedAt as Date,
      } as Parameters<typeof toReadingEntry>[0]),
    );
  return foldReadings(rows);
}

describe("demo farm", () => {
  it("has 4 ponds with 60 days of morning and evening readings, ending yesterday", () => {
    for (const pond of ["pond-1", "pond-2", "pond-3", "pond-4"]) {
      const slots = slotsFor(pond);
      expect(slots).toHaveLength(120);
      expect(new Set(slots.map((s) => s.day)).size).toBe(60);
      expect(slots[slots.length - 1]?.day).toBe("2026-12-09");
      expect(slots.some((s) => s.day === farmDay(now))).toBe(false);
    }
  });

  it("pond 3 oxygen slides down and ends just under the 4.0 limit", () => {
    const slots = slotsFor("pond-3");
    const values = slots.map((s) => s.values.do?.value ?? 0);
    expect(values[values.length - 1]).toBe(3.9);
    expect(Math.min(...values.slice(0, -1))).toBeGreaterThanOrEqual(4);
    const early = values.slice(0, 40).reduce((a, b) => a + b, 0) / 40;
    const late = values.slice(-10).reduce((a, b) => a + b, 0) / 10;
    expect(early - late).toBeGreaterThan(0.8);
    const alerts = alertsFor(slots[slots.length - 1], { do: { min: 4, max: null } });
    expect(alerts).toHaveLength(1);
  });

  it("the other ponds end inside the default limits", () => {
    for (const pond of ["pond-1", "pond-2", "pond-4"]) {
      const last = slotsFor(pond).at(-1);
      const alerts = alertsFor(last, {
        do: { min: 4, max: null }, ph: { min: 7.5, max: 8.5 }, salinity: { min: 10, max: 25 },
        temp: { min: 26, max: 32 }, ammonia: { min: null, max: 0.5 },
      });
      expect(alerts).toEqual([]);
    }
  });

  it("shows a changed-by correction somewhere in the history", () => {
    const changed = slotsFor("pond-1").filter((s) => s.values.ph?.changed);
    expect(changed.length).toBeGreaterThan(0);
  });

  it("is the same farm on every reset, with unique client ids", () => {
    const again = buildDemoData(now);
    expect(again.readings.map((r) => r.do)).toEqual(data.readings.map((r) => r.do));
    const ids = [...data.readings.map((r) => r.clientId), ...data.feeds.map((f) => f.clientId)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(data.feeds.length).toBe(4 * 60 * 4);
  });
});
