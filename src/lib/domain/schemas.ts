import { z } from "zod";
import { METRICS, METRIC_SPECS, FEED_SPEC, SLOTS, TRAY_RESULTS, type Metric } from "./metrics";

const metricValue = (metric: Metric) =>
  z.number().min(METRIC_SPECS[metric].hardMin).max(METRIC_SPECS[metric].hardMax).nullable();

const clientId = z.string().uuid();
const pondId = z.string().min(1).max(64);
/** Phones can have wrong clocks, but not by years. */
const recordedAt = z.iso.datetime({ offset: true });

export const readingInputSchema = z.object({
  clientId,
  pondId,
  slot: z.enum(SLOTS),
  do: metricValue("do"),
  ph: metricValue("ph"),
  salinity: metricValue("salinity"),
  temp: metricValue("temp"),
  ammonia: metricValue("ammonia"),
  touched: z.array(z.enum(METRICS)).max(METRICS.length),
  recordedAt,
});
export type ReadingInput = z.infer<typeof readingInputSchema>;

export const feedInputSchema = z.object({
  clientId,
  pondId,
  meal: z.number().int().min(1).max(8),
  kg: z.number().min(FEED_SPEC.hardMin).max(FEED_SPEC.hardMax),
  trayResult: z.enum(TRAY_RESULTS),
  recordedAt,
});
export type FeedInput = z.infer<typeof feedInputSchema>;

export const SYNC_BATCH = 50;

export const syncRequestSchema = z.object({
  cursor: z.object({
    epoch: z.string().max(64).nullable(),
    readings: z.number().int().min(0),
    feeds: z.number().int().min(0),
  }),
  readings: z.array(readingInputSchema).max(SYNC_BATCH),
  feeds: z.array(feedInputSchema).max(SYNC_BATCH),
});
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export const limitsInputSchema = z.object({
  pondId,
  limits: z
    .array(
      z
        .object({
          metric: z.enum(METRICS),
          min: z.number().finite().nullable(),
          max: z.number().finite().nullable(),
        })
        .refine((l) => l.min === null || l.max === null || l.min < l.max, {
          message: "min_above_max",
        })
        .refine(
          (l) => {
            const spec = METRIC_SPECS[l.metric];
            const inside = (v: number | null) => v === null || (v >= spec.hardMin && v <= spec.hardMax);
            return inside(l.min) && inside(l.max);
          },
          { message: "out_of_range" },
        ),
    )
    .min(1)
    .max(METRICS.length),
});

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const newPondSchema = z.object({
  name: z.string().trim().max(40).optional(),
  areaAcres: z.coerce.number().min(0.1).max(100),
  stockedOn: dayString,
  seedCount: z.coerce.number().int().min(1000).max(5_000_000),
});

export const harvestSchema = z.object({
  pondId,
  harvestKg: z.coerce.number().min(1).max(200_000),
});

export const demoSignInSchema = z.object({
  role: z.enum(["owner", "technician"]),
  locale: z.enum(["te", "en"]),
});
