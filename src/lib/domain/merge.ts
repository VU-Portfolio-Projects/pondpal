import { METRICS, type Metric, type Slot } from "./metrics";
import type { ReadingEntry } from "./types";

export interface FieldValue {
  value: number;
  by: string;
  byName: string;
  at: string;
  clientId: string;
  /** True when this value replaced what an earlier save had for the field. */
  changed: boolean;
}

/** What the farm sees for one pond, one day, one slot. */
export interface SlotReading {
  pondId: string;
  day: string;
  slot: Slot;
  values: Record<Metric, FieldValue | null>;
  /** Time of the first save in the slot: where the point sits on a chart. */
  firstAt: string;
  lastAt: string;
  entryIds: string[];
}

function byTime(a: ReadingEntry, b: ReadingEntry): number {
  // clientId breaks ties so every phone and the server fold the same way.
  return a.recordedAt.localeCompare(b.recordedAt) || a.clientId.localeCompare(b.clientId);
}

/**
 * Folds every save for one slot into one reading, field by field.
 *
 * Rule: for each field, the latest save that actually changed that field wins.
 * If nobody changed it, the latest save's value stands. So when Ravi corrects
 * the pH while Suresh, on another phone with no signal, corrects the oxygen,
 * both corrections survive, and each field remembers who set it.
 */
export function foldSlot(entries: ReadingEntry[]): SlotReading {
  const sorted = [...entries].sort(byTime);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) throw new Error("foldSlot needs at least one entry");

  const values = {} as Record<Metric, FieldValue | null>;
  for (const metric of METRICS) {
    let winner: ReadingEntry | undefined;
    let winnerTouched = false;
    let seen = 0;
    for (const entry of sorted) {
      if (entry[metric] === null) continue;
      seen += 1;
      const touched = entry.touched.includes(metric);
      if (touched || !winnerTouched) {
        winner = entry;
        winnerTouched = touched;
      }
    }
    const value = winner?.[metric];
    values[metric] =
      winner && value !== null && value !== undefined
        ? {
            value,
            by: winner.recordedBy,
            byName: winner.recordedByName,
            at: winner.recordedAt,
            clientId: winner.clientId,
            changed: seen > 1 && winner.clientId !== first.clientId,
          }
        : null;
  }

  return {
    pondId: first.pondId,
    day: first.day,
    slot: first.slot,
    values,
    firstAt: first.recordedAt,
    lastAt: last.recordedAt,
    entryIds: sorted.map((e) => e.clientId),
  };
}

/** Folds a pond's entries into slot readings, oldest first. */
export function foldReadings(entries: ReadingEntry[]): SlotReading[] {
  const groups = new Map<string, ReadingEntry[]>();
  for (const entry of entries) {
    const key = `${entry.pondId}|${entry.day}|${entry.slot}`;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return [...groups.values()]
    .map(foldSlot)
    .sort((a, b) => a.day.localeCompare(b.day) || a.slot.localeCompare(b.slot));
}

/** The fields whose value was replaced by a later save. */
export function changedFields(reading: SlotReading): { metric: Metric; field: FieldValue }[] {
  const out: { metric: Metric; field: FieldValue }[] = [];
  for (const metric of METRICS) {
    const field = reading.values[metric];
    if (field?.changed) out.push({ metric, field });
  }
  return out;
}
