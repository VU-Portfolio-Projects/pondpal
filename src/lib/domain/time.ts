import type { Slot } from "./metrics";

/** Every farm in the demo is in Andhra Pradesh. */
export const FARM_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The farm's calendar day for an instant, as YYYY-MM-DD. */
export function farmDay(at: Date | string | number): string {
  const ms = new Date(at).getTime() + IST_OFFSET_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Hour of the day (0 to 23) on the farm. */
export function farmHour(at: Date | string | number): number {
  return new Date(new Date(at).getTime() + IST_OFFSET_MS).getUTCHours();
}

/** Morning until noon, evening after. */
export function slotFor(at: Date | string | number): Slot {
  return farmHour(at) < 12 ? "am" : "pm";
}

/** The instant of a farm-local wall clock time. */
export function farmInstant(day: string, hour: number, minute = 0): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, hour, minute) - IST_OFFSET_MS);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromDay: string, toDay: string): number {
  const a = Date.parse(`${fromDay}T00:00:00Z`);
  const b = Date.parse(`${toDay}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

/** Day of culture: stocking day is day 1. */
export function dayOfCulture(stockedOn: string, onDay: string): number {
  return Math.max(1, daysBetween(stockedOn, onDay) + 1);
}

/** A date at noon UTC for a farm day; safe to format in any time zone as that day. */
export function dayToDate(day: string): Date {
  return farmInstant(day, 12);
}
