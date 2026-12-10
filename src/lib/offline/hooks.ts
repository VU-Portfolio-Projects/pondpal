"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useSyncExternalStore } from "react";
import { foldReadings, type SlotReading } from "../domain/merge";
import { defaultBounds, METRICS, type Bounds, type Metric } from "../domain/metrics";
import type { LimitRow, Me, PondRow } from "../domain/types";
import { getMeta, localDb, type LocalFeed, type LocalReading } from "./db";
import { getServerSyncState, getSyncState, subscribeSync } from "./sync-client";

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** False only when the phone itself reports no connection. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function useSyncState() {
  return useSyncExternalStore(subscribeSync, getSyncState, getServerSyncState);
}

/** How many entries exist only on this phone. `undefined` while IndexedDB opens. */
export function useWaitingCount(): number | undefined {
  return useLiveQuery(() => localDb().outbox.count(), []);
}

export interface LocalSession {
  me: Me | null;
  signedOut: boolean;
  lastSyncedAt: string | null;
}

export function useLocalSession(): LocalSession | undefined {
  return useLiveQuery(async () => {
    const [me, signedOut, lastSyncedAt] = await Promise.all([
      getMeta<Me>("me"),
      getMeta<boolean>("signedOut"),
      getMeta<string>("lastSyncedAt"),
    ]);
    return { me: me ?? null, signedOut: signedOut === true, lastSyncedAt: lastSyncedAt ?? null };
  }, []);
}

export interface PondData {
  /** null: this phone has no such pond. */
  pond: PondRow | null;
  limits: LimitRow[];
  readings: LocalReading[];
  feeds: LocalFeed[];
  /** Has this phone ever finished a sync? */
  everSynced: boolean;
}

/** One pond with everything the phone holds for it. `undefined` while loading. */
export function usePondData(pondId: string): PondData | undefined {
  return useLiveQuery(async () => {
    const d = localDb();
    const [pond, limits, readings, feeds, cursor] = await Promise.all([
      d.ponds.get(pondId),
      d.limits.where("pondId").equals(pondId).toArray(),
      d.readings.where("pondId").equals(pondId).toArray(),
      d.feeds.where("pondId").equals(pondId).toArray(),
      d.meta.get("cursor"),
    ]);
    return { pond: pond ?? null, limits, readings, feeds, everSynced: cursor !== undefined };
  }, [pondId]);
}

export function useSlots(readings: LocalReading[] | undefined): SlotReading[] {
  return useMemo(() => (readings ? foldReadings(readings) : []), [readings]);
}

export function boundsFrom(limits: LimitRow[]): Record<Metric, Bounds> {
  const out = {} as Record<Metric, Bounds>;
  for (const metric of METRICS) out[metric] = defaultBounds(metric);
  for (const l of limits) out[l.metric] = { min: l.min, max: l.max };
  return out;
}

/** Entries per pond that have not reached the server yet. */
export function usePendingForPond(pondId: string): number | undefined {
  return useLiveQuery(
    async () => {
      const items = await localDb().outbox.toArray();
      return items.filter((i) => i.payload.pondId === pondId).length;
    },
    [pondId],
  );
}
