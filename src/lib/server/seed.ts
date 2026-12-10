import { eq, sql } from "drizzle-orm";
import { METRICS, METRIC_SPECS, roundTo, type TrayResult } from "../domain/metrics";
import { addDays, farmDay, farmInstant } from "../domain/time";
import { estimatedBiomassKg } from "../domain/fcr";
import { db, schema } from "./db";

export const DEMO_FARM_ID = "demo-farm";
export const DEMO_USERS = {
  owner: { id: "demo-owner", name: "Srinivasa Rao", role: "owner" },
  technician: { id: "demo-tech-ravi", name: "Ravi", role: "technician" },
  second: { id: "demo-tech-suresh", name: "Suresh", role: "technician" },
} as const;

const DAYS = 60;

interface PondSeed {
  id: string;
  number: number;
  areaAcres: number;
  stockedDaysAgo: number;
  seedCount: number;
  /** How much feed this pond uses per kg of growth: drives the FCR on screen. */
  feedFactor: number;
  salinity: number;
  doBase: number;
}

const PONDS: PondSeed[] = [
  { id: "pond-1", number: 1, areaAcres: 1.5, stockedDaysAgo: 84, seedCount: 180_000, feedFactor: 1.22, salinity: 14, doBase: 5.4 },
  { id: "pond-2", number: 2, areaAcres: 1.2, stockedDaysAgo: 71, seedCount: 150_000, feedFactor: 1.48, salinity: 16, doBase: 5.1 },
  { id: "pond-3", number: 3, areaAcres: 2.0, stockedDaysAgo: 62, seedCount: 240_000, feedFactor: 1.31, salinity: 12, doBase: 5.3 },
  { id: "pond-4", number: 4, areaAcres: 1.0, stockedDaysAgo: 64, seedCount: 120_000, feedFactor: 1.27, salinity: 18, doBase: 5.6 },
];

/** Small seeded generator: the demo farm looks the same after every reset. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type ReadingInsert = typeof schema.readings.$inferInsert;
type FeedInsert = typeof schema.feeds.$inferInsert;

/** Builds the demo readings and feeds that end at `now`. Pure: no database. */
export function buildDemoData(now: Date) {
  const today = farmDay(now);
  const readings: ReadingInsert[] = [];
  const feeds: FeedInsert[] = [];
  const techs = [DEMO_USERS.technician, DEMO_USERS.second];

  for (const pond of PONDS) {
    const rand = mulberry32(pond.number * 7919);
    const noise = (spread: number) => (rand() - 0.5) * 2 * spread;
    const slots: { day: string; slot: "am" | "pm"; at: Date; doc: number; index: number }[] = [];

    for (let back = DAYS; back >= 1; back--) {
      const day = addDays(today, -back);
      const doc = pond.stockedDaysAgo - back;
      if (doc < 1) continue;
      for (const slot of ["am", "pm"] as const) {
        const at = farmInstant(day, slot === "am" ? 6 : 17, slot === "am" ? 10 + pond.number * 4 : 30 + pond.number * 4);
        if (at.getTime() > now.getTime()) continue;
        slots.push({ day, slot, at, doc, index: slots.length });
      }
    }
    // 60 days of readings ending yesterday evening. Today is left empty on
    // purpose: the first reading a visitor logs is a new point on the chart.
    const window = slots.slice(-DAYS * 2);
    const lastIndex = window.length - 1;

    window.forEach((s, i) => {
      const am = s.slot === "am";
      const who = techs[(Math.floor(i / 2) + pond.number) % 7 === 0 ? 1 : 0] ?? DEMO_USERS.technician;
      let dissolved = pond.doBase + (am ? -0.35 : 0.9) + noise(0.25);
      if (pond.id === "pond-3") {
        // The story of the demo: oxygen sliding for two weeks, and the latest
        // reading sits just under the farm's 4.0 mg/L limit.
        const fromEnd = lastIndex - i;
        const slide = Math.max(0, 1 - fromEnd / 28);
        dissolved = 5.5 + (am ? -0.2 : 0.35) - slide * 1.45 + noise(0.08);
        dissolved = Math.max(dissolved, 4.0);
        if (fromEnd === 0) dissolved = 3.9;
      }
      const row: ReadingInsert = {
        pondId: pond.id,
        clientId: `seed-${pond.id}-${s.day}-${s.slot}`,
        day: s.day,
        slot: s.slot,
        do: roundTo(dissolved, 1),
        ph: roundTo((am ? 7.8 : 8.2) + noise(0.12), 1),
        salinity: Math.round(pond.salinity + Math.sin(i / 17) * 1.5 + noise(0.4)),
        temp: roundTo(Math.round(((am ? 27.8 : 30.6) + Math.sin(i / 23) * 0.8 + noise(0.4)) * 2) / 2, 1),
        ammonia: roundTo(Math.round((0.05 + (s.doc / 120) * 0.2 + noise(0.03)) * 20) / 20, 2),
        touched: [...METRICS],
        recordedAt: s.at,
        syncedAt: new Date(s.at.getTime() + 20 * 60 * 1000),
        recordedBy: who.id,
        recordedByName: who.name,
      };
      readings.push(row);

      // A few slots where the second technician corrected one field later:
      // this is what "changed by" looks like in the history.
      if (pond.id !== "pond-3" && i % 31 === 12 && i < lastIndex - 4) {
        const other = who.id === DEMO_USERS.technician.id ? DEMO_USERS.second : DEMO_USERS.technician;
        const correctedAt = new Date(s.at.getTime() + 35 * 60 * 1000);
        readings.push({
          pondId: pond.id,
          clientId: `seed-${pond.id}-${s.day}-${s.slot}-fix`,
          day: s.day,
          slot: s.slot,
          do: null,
          ph: roundTo((row.ph ?? 8) + 0.2, 1),
          salinity: null,
          temp: null,
          ammonia: null,
          touched: ["ph"],
          recordedAt: correctedAt,
          syncedAt: new Date(correctedAt.getTime() + 3 * 60 * 60 * 1000),
          recordedBy: other.id,
          recordedByName: other.name,
        });
      }
    });

    // Feed: four meals a day, growing with the estimated biomass.
    const days = [...new Set(window.map((s) => s.day))];
    for (const day of days) {
      const doc = pond.stockedDaysAgo - Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
      const growth = estimatedBiomassKg(pond.seedCount, doc) - estimatedBiomassKg(pond.seedCount, doc - 1);
      const dayKg = Math.max(2, growth * pond.feedFactor * (1 + noise(0.06)));
      const mealHours = [6, 10, 14, 18];
      mealHours.forEach((hour, m) => {
        const at = farmInstant(day, hour, 40 + pond.number * 3);
        if (at.getTime() > now.getTime()) return;
        const r = rand();
        const tray: TrayResult = r < 0.68 ? "empty" : r < 0.93 ? "some" : "lots";
        const who = techs[(m + pond.number) % 5 === 0 ? 1 : 0] ?? DEMO_USERS.technician;
        feeds.push({
          pondId: pond.id,
          clientId: `seed-${pond.id}-${day}-meal-${m + 1}`,
          day,
          meal: m + 1,
          kg: Math.max(0.5, Math.round((dayKg / 4) * 2) / 2),
          trayResult: tray,
          recordedAt: at,
          syncedAt: new Date(at.getTime() + 25 * 60 * 1000),
          recordedBy: who.id,
          recordedByName: who.name,
        });
      });
    }
  }
  return { today, readings, feeds };
}

function chunk<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/**
 * Puts the demo farm back to its starting state: 4 ponds, 60 days of readings
 * ending now. Runs nightly from a Vercel schedule, on the first demo sign-in of
 * the day, and from the menu's "start over" action.
 */
export async function resetDemo(now = new Date()): Promise<{ epoch: string; readings: number; feeds: number }> {
  const data = buildDemoData(now);
  const epoch = `${data.today}-${now.getTime().toString(36)}`;

  await db().transaction(async (tx) => {
    // One reset at a time, even if two visitors sign in at the same second.
    await tx.execute(sql`select pg_advisory_xact_lock(7710)`);

    await tx
      .insert(schema.farms)
      .values({ id: DEMO_FARM_ID, name: "Sri Lakshmi Aqua Farm", village: "Gudur, Nellore", seedEpoch: epoch, seededDay: data.today })
      .onConflictDoUpdate({ target: schema.farms.id, set: { seedEpoch: epoch, seededDay: data.today } });

    await tx
      .insert(schema.users)
      .values(Object.values(DEMO_USERS).map((u) => ({ ...u, farmId: DEMO_FARM_ID })))
      .onConflictDoNothing();

    // Deleting the ponds removes their readings, feeds and limits with them.
    await tx.delete(schema.ponds).where(eq(schema.ponds.farmId, DEMO_FARM_ID));

    await tx.insert(schema.ponds).values(
      PONDS.map((p) => ({
        id: p.id,
        farmId: DEMO_FARM_ID,
        number: p.number,
        areaAcres: p.areaAcres,
        stockedOn: addDays(data.today, -(p.stockedDaysAgo - 1)),
        seedCount: p.seedCount,
        updatedAt: now,
      })),
    );

    await tx.insert(schema.limits).values(
      PONDS.flatMap((p) =>
        METRICS.map((metric) => ({
          pondId: p.id,
          metric,
          min: METRIC_SPECS[metric].defaultMin,
          max: METRIC_SPECS[metric].defaultMax,
          updatedAt: now,
        })),
      ),
    );

    for (const rows of chunk(data.readings, 250)) await tx.insert(schema.readings).values(rows);
    for (const rows of chunk(data.feeds, 250)) await tx.insert(schema.feeds).values(rows);
  });

  return { epoch, readings: data.readings.length, feeds: data.feeds.length };
}

/**
 * Resets the demo farm unless it was reset in the last minute. Used by the
 * menu action and the nightly schedule, so a stuck finger, a repeated
 * schedule delivery or two runs overlapping cannot hammer the database.
 */
export async function resetDemoUnlessRecent(now = new Date()): Promise<boolean> {
  const [farm] = await db()
    .select({ epoch: schema.farms.seedEpoch })
    .from(schema.farms)
    .where(eq(schema.farms.id, DEMO_FARM_ID));
  const lastReset = parseInt(farm?.epoch.split("-").pop() ?? "", 36);
  if (Number.isFinite(lastReset) && now.getTime() - lastReset < 60_000) return false;
  await resetDemo(now);
  return true;
}

/** Rebuilds the demo farm if it has never been built or is from an earlier day. */
export async function ensureDemoFresh(now = new Date()): Promise<void> {
  const [farm] = await db()
    .select({ seededDay: schema.farms.seededDay })
    .from(schema.farms)
    .where(eq(schema.farms.id, DEMO_FARM_ID));
  if (farm?.seededDay === farmDay(now)) return;
  await resetDemo(now);
}
