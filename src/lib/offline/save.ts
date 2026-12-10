import { METRICS, type Metric, type Slot, type TrayResult } from "../domain/metrics";
import { farmDay } from "../domain/time";
import type { Me, MetricValues } from "../domain/types";
import { localDb } from "./db";

export interface NewReading {
  clientId: string;
  pondId: string;
  slot: Slot;
  values: MetricValues;
  touched: Metric[];
}

/**
 * Saving is one IndexedDB transaction: the reading the screens show and the
 * outbox item the sync engine sends are written together or not at all. The
 * network is not involved, so this takes a few milliseconds with no signal.
 *
 * `clientId` comes from the form, made once when the form opens. Tapping Save
 * twice writes the same row twice, which is one row.
 */
export async function saveReading(input: NewReading, me: Me, now = new Date()): Promise<void> {
  const d = localDb();
  const recordedAt = now.toISOString();
  const values = Object.fromEntries(METRICS.map((m) => [m, input.values[m]])) as MetricValues;
  await d.transaction("rw", [d.readings, d.outbox], async () => {
    await d.readings.put({
      ...values,
      clientId: input.clientId,
      pondId: input.pondId,
      day: farmDay(now),
      slot: input.slot,
      touched: input.touched,
      recordedAt,
      recordedBy: me.id,
      recordedByName: me.name,
      synced: 0,
    });
    await d.outbox.put({
      clientId: input.clientId,
      kind: "reading",
      createdAt: now.getTime(),
      payload: {
        ...values,
        clientId: input.clientId,
        pondId: input.pondId,
        slot: input.slot,
        touched: input.touched,
        recordedAt,
      },
    });
  });
}

export interface NewFeed {
  clientId: string;
  pondId: string;
  meal: number;
  kg: number;
  trayResult: TrayResult;
}

export async function saveFeed(input: NewFeed, me: Me, now = new Date()): Promise<void> {
  const d = localDb();
  const recordedAt = now.toISOString();
  await d.transaction("rw", [d.feeds, d.outbox], async () => {
    await d.feeds.put({
      ...input,
      day: farmDay(now),
      recordedAt,
      recordedBy: me.id,
      recordedByName: me.name,
      synced: 0,
    });
    await d.outbox.put({
      clientId: input.clientId,
      kind: "feed",
      createdAt: now.getTime(),
      payload: { ...input, recordedAt },
    });
  });
}
