import { SYNC_BATCH, type FeedInput, type ReadingInput, type SyncRequest } from "../domain/schemas";
import type { SyncCursor, SyncResponse } from "../sync-types";
import { LOCK_NAME } from "./constants";
import { EMPTY_CURSOR, getMeta, localDb, setMeta, type OutboxItem } from "./db";

export type FlushFailure = "offline" | "signed_out" | "server";

export interface FlushResult {
  ok: boolean;
  reason?: FlushFailure;
  /** Entries the server confirmed in this run. */
  sent: number;
  /** Rows downloaded in this run. */
  pulled: number;
  /** Another tab or the service worker was already syncing. */
  busy?: boolean;
}

const MAX_ROUNDS = 40;

async function applyResponse(res: SyncResponse, batch: OutboxItem[]): Promise<void> {
  const d = localDb();
  await d.transaction("rw", [d.ponds, d.limits, d.readings, d.feeds, d.outbox, d.meta], async () => {
    const done = new Set([...res.accepted, ...res.rejected.map((r) => r.clientId)]);
    await d.outbox.bulkDelete(batch.filter((b) => done.has(b.clientId)).map((b) => b.clientId));

    // An entry the server refused will never be stored: drop the local copy
    // too, so the phone does not show a reading nobody else can see.
    for (const r of res.rejected) {
      await d.readings.delete(r.clientId);
      await d.feeds.delete(r.clientId);
    }
    if (res.replace) {
      // The farm's data was rebuilt (nightly demo reset), or this is the first
      // download. Drop the downloaded copy; entries written on this phone and
      // not yet confirmed stay. Everything else comes fresh from below.
      await d.readings.where("clientId").noneOf(batch.map((b) => b.clientId)).and((r) => r.synced === 1).delete();
      await d.feeds.where("clientId").noneOf(batch.map((b) => b.clientId)).and((f) => f.synced === 1).delete();
    }
    for (const id of res.accepted) {
      await d.readings.update(id, { synced: 1 });
      await d.feeds.update(id, { synced: 1 });
    }

    await d.ponds.clear();
    await d.ponds.bulkPut(res.ponds);
    await d.limits.clear();
    await d.limits.bulkPut(res.limits);
    await d.readings.bulkPut(res.readings.map((r) => ({ ...r, synced: 1 as const })));
    await d.feeds.bulkPut(res.feeds.map((f) => ({ ...f, synced: 1 as const })));

    await d.meta.bulkPut([
      { key: "cursor", value: res.cursor },
      { key: "me", value: res.me },
      { key: "lastSyncedAt", value: res.serverTime },
    ]);
  });
}

async function run(): Promise<FlushResult> {
  const d = localDb();
  let sent = 0;
  let pulled = 0;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const batch = await d.outbox.orderBy("createdAt").limit(SYNC_BATCH).toArray();
    const cursor = (await getMeta<SyncCursor>("cursor")) ?? EMPTY_CURSOR;
    const body: SyncRequest = {
      cursor,
      readings: batch.filter((b) => b.kind === "reading").map((b) => b.payload as ReadingInput),
      feeds: batch.filter((b) => b.kind === "feed").map((b) => b.payload as FeedInput),
    };

    let response: Response;
    try {
      response = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(body),
      });
    } catch {
      return { ok: false, reason: "offline", sent, pulled };
    }
    if (response.status === 401) {
      await setMeta("signedOut", true);
      return { ok: false, reason: "signed_out", sent, pulled };
    }
    if (!response.ok) return { ok: false, reason: "server", sent, pulled };

    let data: SyncResponse;
    try {
      data = (await response.json()) as SyncResponse;
    } catch {
      return { ok: false, reason: "server", sent, pulled };
    }
    await applyResponse(data, batch);
    await setMeta("signedOut", false);
    sent += data.accepted.length;
    pulled += data.readings.length + data.feeds.length;

    const left = await d.outbox.count();
    if (left === 0) return { ok: true, sent, pulled };
    // Nothing from this batch was taken: stop instead of spinning.
    if (batch.length > 0 && data.accepted.length + data.rejected.length === 0) {
      return { ok: false, reason: "server", sent, pulled };
    }
  }
  return { ok: true, sent, pulled };
}

/**
 * Sends the outbox in batches and downloads what is new. Runs in the page and
 * in the service worker (Background Sync). A Web Lock keeps the two from
 * sending at once; if they ever did, the server's unique client_id would still
 * store each entry once.
 */
export async function flushOutbox(): Promise<FlushResult> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks) return run();
  return locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
    if (!lock) return { ok: true, sent: 0, pulled: 0, busy: true };
    return run();
  });
}
