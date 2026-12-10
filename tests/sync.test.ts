import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localDb, wipeLocal } from "@/lib/offline/db";
import { flushOutbox } from "@/lib/offline/flush";
import { saveFeed, saveReading } from "@/lib/offline/save";
import type { SyncRequest } from "@/lib/domain/schemas";
import type { Me } from "@/lib/domain/types";
import type { SyncResponse } from "@/lib/sync-types";

const me: Me = { id: "ravi", name: "Ravi", role: "technician", farmId: "f", farmName: "Farm", village: "V" };
const values = { do: 3.9, ph: 7.9, salinity: 12, temp: 28, ammonia: 0.1 };

/** A tiny stand-in for /api/sync: stores each client_id once. */
function fakeServer() {
  const stored = new Map<string, unknown>();
  let calls = 0;
  const handler = async (_url: unknown, init?: RequestInit) => {
    calls += 1;
    const body = JSON.parse(String(init?.body)) as SyncRequest;
    const accepted: string[] = [];
    for (const r of [...body.readings, ...body.feeds]) {
      if (!stored.has(r.clientId)) stored.set(r.clientId, r);
      accepted.push(r.clientId);
    }
    const response: SyncResponse = {
      me, cursor: { epoch: "e1", readings: stored.size, feeds: 0 }, replace: body.cursor.epoch !== "e1",
      accepted, rejected: [], ponds: [], limits: [], readings: [], feeds: [], serverTime: new Date().toISOString(),
    };
    return new Response(JSON.stringify(response), { status: 200 });
  };
  return { stored, handler, calls: () => calls };
}

beforeEach(async () => {
  await wipeLocal();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saving with no network", () => {
  it("writes the reading and its outbox item together, without any fetch", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await saveReading({ clientId: "c1", pondId: "pond-3", slot: "am", values, touched: ["do"] }, me);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await localDb().outbox.count()).toBe(1);
    expect((await localDb().readings.get("c1"))?.synced).toBe(0);
  });

  it("a double tap on Save is one entry", async () => {
    const input = { clientId: "c1", pondId: "pond-3", slot: "am" as const, values, touched: [] };
    await saveReading(input, me);
    await saveReading(input, me);
    expect(await localDb().outbox.count()).toBe(1);
    expect(await localDb().readings.count()).toBe(1);
  });
});

describe("sync engine", () => {
  it("keeps entries in the outbox while offline, then sends them once", async () => {
    await saveReading({ clientId: "c1", pondId: "pond-3", slot: "am", values, touched: ["do"] }, me);
    await saveFeed({ clientId: "c2", pondId: "pond-3", meal: 1, kg: 12, trayResult: "empty" }, me);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const offline = await flushOutbox();
    expect(offline).toMatchObject({ ok: false, reason: "offline" });
    expect(await localDb().outbox.count()).toBe(2);

    const server = fakeServer();
    vi.stubGlobal("fetch", vi.fn(server.handler));
    const online = await flushOutbox();
    expect(online).toMatchObject({ ok: true, sent: 2 });
    expect(await localDb().outbox.count()).toBe(0);
    expect((await localDb().readings.get("c1"))?.synced).toBe(1);
    expect(server.stored.size).toBe(2);
  });

  it("a retry after a lost response does not store the entry twice", async () => {
    await saveReading({ clientId: "c1", pondId: "pond-3", slot: "am", values, touched: ["do"] }, me);
    const server = fakeServer();
    let first = true;
    vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
      const response = await server.handler(url, init);
      if (first) {
        first = false;
        // The server stored it, but the answer never reached the phone.
        throw new TypeError("timeout");
      }
      return response;
    }));
    expect((await flushOutbox()).ok).toBe(false);
    expect(await localDb().outbox.count()).toBe(1);
    expect((await flushOutbox()).ok).toBe(true);
    expect(await localDb().outbox.count()).toBe(0);
    expect(server.stored.size).toBe(1);
  });

  it("sends a large backlog in batches of 50", async () => {
    for (let i = 0; i < 120; i++) {
      await saveFeed({ clientId: `f${i}`, pondId: "pond-1", meal: 1, kg: 5, trayResult: "empty" }, me, new Date(Date.now() + i));
    }
    const server = fakeServer();
    vi.stubGlobal("fetch", vi.fn(server.handler));
    const result = await flushOutbox();
    expect(result).toMatchObject({ ok: true, sent: 120 });
    expect(server.calls()).toBe(3);
  });

  it("keeps the outbox and reports sign-out when the session has expired", async () => {
    await saveReading({ clientId: "c1", pondId: "pond-3", slot: "am", values, touched: [] }, me);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    expect(await flushOutbox()).toMatchObject({ ok: false, reason: "signed_out" });
    expect(await localDb().outbox.count()).toBe(1);
  });

  it("after a demo reset keeps unsent entries and drops the old downloaded copy", async () => {
    const d = localDb();
    await d.readings.put({ clientId: "old", pondId: "pond-1", day: "2026-12-01", slot: "am", ...values, touched: [], recordedAt: "2026-12-01T01:00:00.000Z", recordedBy: "x", recordedByName: "X", synced: 1 });
    await d.meta.put({ key: "cursor", value: { epoch: "e0", readings: 9, feeds: 9 } });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await saveReading({ clientId: "mine", pondId: "pond-3", slot: "am", values, touched: ["do"] }, me);

    let keep = true;
    vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as SyncRequest;
      const response: SyncResponse = {
        me, cursor: { epoch: "e1", readings: 0, feeds: 0 }, replace: true,
        accepted: keep ? [] : body.readings.map((r) => r.clientId), rejected: [],
        ponds: [], limits: [], readings: [], feeds: [], serverTime: new Date().toISOString(),
      };
      return new Response(JSON.stringify(response), { status: 200 });
    }));
    await flushOutbox();
    expect(await d.readings.get("old")).toBeUndefined();
    expect(await d.readings.get("mine")).toBeDefined();
    keep = false;
    await flushOutbox();
    expect(await d.outbox.count()).toBe(0);
  });
});
