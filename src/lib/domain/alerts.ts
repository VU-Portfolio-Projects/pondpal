import { METRICS, rangeState, type Bounds, type Metric, type Slot } from "./metrics";
import type { SlotReading } from "./merge";

export interface Alert {
  pondId: string;
  metric: Metric;
  state: "low" | "high";
  value: number;
  limit: number;
  day: string;
  slot: Slot;
}

/**
 * Alerts come only from a pond's latest reading: a value outside the limit the
 * farm set for that pond. PondPal reports the crossing and nothing else.
 */
export function alertsFor(
  latest: SlotReading | undefined,
  bounds: Partial<Record<Metric, Bounds>>,
): Alert[] {
  if (!latest) return [];
  const alerts: Alert[] = [];
  for (const metric of METRICS) {
    const field = latest.values[metric];
    const b = bounds[metric];
    if (!field || !b) continue;
    const state = rangeState(field.value, b);
    if (state === "ok") continue;
    const limit = state === "low" ? b.min : b.max;
    if (limit === null) continue;
    alerts.push({
      pondId: latest.pondId,
      metric,
      state,
      value: field.value,
      limit,
      day: latest.day,
      slot: latest.slot,
    });
  }
  return alerts;
}
