import Dexie, { type Table } from "dexie";
import type { FeedInput, ReadingInput } from "../domain/schemas";
import type { FeedEntry, LimitRow, Me, PondRow, ReadingEntry } from "../domain/types";
import type { SyncCursor } from "../sync-types";

/** 0 = only on this phone so far, 1 = the server has it. */
export type LocalReading = ReadingEntry & { synced: 0 | 1 };
export type LocalFeed = FeedEntry & { synced: 0 | 1 };

export type OutboxItem =
  | { clientId: string; kind: "reading"; payload: ReadingInput; createdAt: number }
  | { clientId: string; kind: "feed"; payload: FeedInput; createdAt: number };

export interface MetaRow {
  key: string;
  value: unknown;
}

/**
 * The phone's own copy of the farm. Screens read from here, never from the
 * network, so they open the same with or without signal.
 */
export class PondPalDb extends Dexie {
  ponds!: Table<PondRow, string>;
  limits!: Table<LimitRow, [string, string]>;
  readings!: Table<LocalReading, string>;
  feeds!: Table<LocalFeed, string>;
  outbox!: Table<OutboxItem, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super("pondpal");
    this.version(1).stores({
      ponds: "id",
      limits: "[pondId+metric], pondId",
      readings: "clientId, pondId, [pondId+day]",
      feeds: "clientId, pondId, [pondId+day]",
      outbox: "clientId, createdAt",
      meta: "key",
    });
  }
}

let instance: PondPalDb | undefined;

export function localDb(): PondPalDb {
  instance ??= new PondPalDb();
  return instance;
}

export const EMPTY_CURSOR: SyncCursor = { epoch: null, readings: 0, feeds: 0 };

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await localDb().meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await localDb().meta.put({ key, value });
}

export const getMe = () => getMeta<Me>("me");

/** Removes everything this phone holds. Used on sign-out. */
export async function wipeLocal(): Promise<void> {
  const d = localDb();
  await d.transaction("rw", [d.ponds, d.limits, d.readings, d.feeds, d.outbox, d.meta], async () => {
    await Promise.all([
      d.ponds.clear(),
      d.limits.clear(),
      d.readings.clear(),
      d.feeds.clear(),
      d.outbox.clear(),
      d.meta.clear(),
    ]);
  });
}
