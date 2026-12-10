import { inArray } from "drizzle-orm";
import { syncRequestSchema } from "@/lib/domain/schemas";
import { farmDay } from "@/lib/domain/time";
import { getSession } from "@/lib/server/auth";
import {
  feedsAfter,
  getFarm,
  listLimits,
  listPonds,
  readingsAfter,
  toFeedEntry,
  toReadingEntry,
} from "@/lib/server/data";
import { db, schema } from "@/lib/server/db";
import type { SyncResponse } from "@/lib/sync-types";

function problem(status: number, code: string) {
  return Response.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * One round trip does both directions:
 *   push  entries from the phone's outbox, stored once per client_id
 *   pull  everything stored since the phone's cursor
 *
 * Sending the same entry twice is safe: the unique client_id makes the second
 * insert a no-op, and the entry is still reported as accepted so the phone can
 * clear it from its outbox.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return problem(401, "signed_out");

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return problem(400, "bad_json");
  }
  const parsed = syncRequestSchema.safeParse(json);
  if (!parsed.success) return problem(400, "invalid_body");
  const body = parsed.data;

  const farm = await getFarm(session.farmId);
  if (!farm) return problem(401, "signed_out");

  const ponds = await listPonds(farm.id);
  const pondIds = ponds.map((p) => p.id);
  const known = new Set(pondIds);

  const accepted: string[] = [];
  const rejected: SyncResponse["rejected"] = [];

  const readingRows = body.readings.flatMap((r) => {
    if (!known.has(r.pondId)) {
      rejected.push({ clientId: r.clientId, reason: "unknown_pond" });
      return [];
    }
    const recordedAt = new Date(r.recordedAt);
    return [
      {
        pondId: r.pondId,
        clientId: r.clientId,
        day: farmDay(recordedAt),
        slot: r.slot,
        do: r.do,
        ph: r.ph,
        salinity: r.salinity,
        temp: r.temp,
        ammonia: r.ammonia,
        touched: r.touched,
        recordedAt,
        // The session decides who wrote it, never the request body.
        recordedBy: session.uid,
        recordedByName: session.name,
      },
    ];
  });
  const feedRows = body.feeds.flatMap((f) => {
    if (!known.has(f.pondId)) {
      rejected.push({ clientId: f.clientId, reason: "unknown_pond" });
      return [];
    }
    const recordedAt = new Date(f.recordedAt);
    return [
      {
        pondId: f.pondId,
        clientId: f.clientId,
        day: farmDay(recordedAt),
        meal: f.meal,
        kg: f.kg,
        trayResult: f.trayResult,
        recordedAt,
        recordedBy: session.uid,
        recordedByName: session.name,
      },
    ];
  });

  if (readingRows.length > 0) {
    await db().insert(schema.readings).values(readingRows).onConflictDoNothing({ target: schema.readings.clientId });
    const stored = await db()
      .select({ clientId: schema.readings.clientId })
      .from(schema.readings)
      .where(inArray(schema.readings.clientId, readingRows.map((r) => r.clientId)));
    accepted.push(...stored.map((s) => s.clientId));
  }
  if (feedRows.length > 0) {
    await db().insert(schema.feeds).values(feedRows).onConflictDoNothing({ target: schema.feeds.clientId });
    const stored = await db()
      .select({ clientId: schema.feeds.clientId })
      .from(schema.feeds)
      .where(inArray(schema.feeds.clientId, feedRows.map((f) => f.clientId)));
    accepted.push(...stored.map((s) => s.clientId));
  }

  // A phone holding data from before a demo reset starts again from zero.
  const replace = body.cursor.epoch !== farm.seedEpoch;
  const from = replace ? { readings: 0, feeds: 0 } : body.cursor;

  const [newReadings, newFeeds, limits] = await Promise.all([
    readingsAfter(pondIds, from.readings),
    feedsAfter(pondIds, from.feeds),
    listLimits(pondIds),
  ]);

  const response: SyncResponse = {
    me: {
      id: session.uid,
      name: session.name,
      role: session.role,
      farmId: farm.id,
      farmName: farm.name,
      village: farm.village,
    },
    cursor: {
      epoch: farm.seedEpoch,
      readings: newReadings[newReadings.length - 1]?.id ?? from.readings,
      feeds: newFeeds[newFeeds.length - 1]?.id ?? from.feeds,
    },
    replace,
    accepted,
    rejected,
    ponds,
    limits,
    readings: newReadings.map(toReadingEntry),
    feeds: newFeeds.map(toFeedEntry),
    serverTime: new Date().toISOString(),
  };
  return Response.json(response, { headers: { "Cache-Control": "no-store" } });
}
