export const METRICS = ["do", "ph", "salinity", "temp", "ammonia"] as const;
export type Metric = (typeof METRICS)[number];

export const SLOTS = ["am", "pm"] as const;
export type Slot = (typeof SLOTS)[number];

export const TRAY_RESULTS = ["empty", "some", "lots"] as const;
export type TrayResult = (typeof TRAY_RESULTS)[number];

export interface MetricSpec {
  /** One tap on the stepper. */
  step: number;
  /** Decimal places shown and stored. */
  decimals: number;
  /** What a meter can physically show. Outside this is a typing mistake. */
  hardMin: number;
  hardMax: number;
  /** Starting limits for a new pond. The owner can change every one of them. */
  defaultMin: number | null;
  defaultMax: number | null;
  /** First value on the form when a pond has no reading yet. */
  start: number;
}

export const METRIC_SPECS: Record<Metric, MetricSpec> = {
  do: { step: 0.1, decimals: 1, hardMin: 0, hardMax: 20, defaultMin: 4, defaultMax: null, start: 5 },
  ph: { step: 0.1, decimals: 1, hardMin: 0, hardMax: 14, defaultMin: 7.5, defaultMax: 8.5, start: 8 },
  salinity: { step: 1, decimals: 0, hardMin: 0, hardMax: 60, defaultMin: 10, defaultMax: 25, start: 15 },
  temp: { step: 0.5, decimals: 1, hardMin: 5, hardMax: 45, defaultMin: 26, defaultMax: 32, start: 29 },
  ammonia: { step: 0.05, decimals: 2, hardMin: 0, hardMax: 10, defaultMin: null, defaultMax: 0.5, start: 0.1 },
};

export const FEED_SPEC = { step: 0.5, decimals: 1, hardMin: 0, hardMax: 500, start: 5 };

export function isMetric(value: string): value is Metric {
  return (METRICS as readonly string[]).includes(value);
}

/** Rounds away floating point dust: 3.9000000001 becomes 3.9. */
export function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface Bounds {
  min: number | null;
  max: number | null;
}

export type RangeState = "ok" | "low" | "high";

/** Compares a value with the limits the farm set. No judgement beyond that. */
export function rangeState(value: number, bounds: Bounds | undefined): RangeState {
  if (!bounds) return "ok";
  if (bounds.min !== null && value < bounds.min) return "low";
  if (bounds.max !== null && value > bounds.max) return "high";
  return "ok";
}

export function defaultBounds(metric: Metric): Bounds {
  const spec = METRIC_SPECS[metric];
  return { min: spec.defaultMin, max: spec.defaultMax };
}
