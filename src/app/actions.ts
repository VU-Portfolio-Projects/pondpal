"use server";

import { and, eq, max } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  demoSignInSchema,
  harvestSchema,
  limitsInputSchema,
  newPondSchema,
} from "@/lib/domain/schemas";
import { METRICS, METRIC_SPECS } from "@/lib/domain/metrics";
import { farmDay } from "@/lib/domain/time";
import { getSession } from "@/lib/server/auth";
import { db, schema } from "@/lib/server/db";
import { DEMO_FARM_ID, DEMO_USERS, ensureDemoFresh, resetDemo } from "@/lib/server/seed";
import { sealSession, SESSION_COOKIE, SESSION_MAX_AGE_S } from "@/lib/session";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "signed_out" | "not_allowed" | "not_found" | "failed" };

/** One-click demo sign-in. There is no signup and no password to guess. */
export async function demoSignIn(formData: FormData): Promise<void> {
  const parsed = demoSignInSchema.safeParse({
    role: formData.get("role"),
    locale: formData.get("locale"),
  });
  if (!parsed.success) redirect("/");
  const { role, locale } = parsed.data;

  await ensureDemoFresh();

  const user = DEMO_USERS[role];
  const token = await sealSession({ uid: user.id, farmId: DEMO_FARM_ID, role: user.role, name: user.name });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  redirect(`/${locale}/ponds`);
}

export async function signOut(): Promise<ActionResult> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  return { ok: true };
}

/**
 * Puts the shared demo farm back to its starting state. Any demo visitor may
 * do this: the farm is sample data, and the same reset runs every night.
 * At most once a minute, so a stuck finger cannot hammer the database.
 */
export async function restartDemo(): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "signed_out" };
  if (session.farmId !== DEMO_FARM_ID) return { ok: false, error: "not_allowed" };
  const [farm] = await db().select({ epoch: schema.farms.seedEpoch }).from(schema.farms).where(eq(schema.farms.id, DEMO_FARM_ID));
  const lastReset = parseInt(farm?.epoch.split("-").pop() ?? "", 36);
  if (Number.isFinite(lastReset) && Date.now() - lastReset < 60_000) return { ok: true };
  await resetDemo();
  return { ok: true };
}

async function ownerOf(pondId: string) {
  const session = await getSession();
  if (!session) return { error: "signed_out" as const };
  if (session.role !== "owner") return { error: "not_allowed" as const };
  const [pond] = await db()
    .select()
    .from(schema.ponds)
    .where(and(eq(schema.ponds.id, pondId), eq(schema.ponds.farmId, session.farmId)));
  if (!pond) return { error: "not_found" as const };
  return { session, pond };
}

/**
 * Saves the limits the owner set for one pond. Only the metrics whose numbers
 * actually changed are written, each stamped with who changed it and when:
 * the latest change to a metric wins, and the pond page shows "changed by".
 */
export async function saveLimits(input: z.input<typeof limitsInputSchema>): Promise<ActionResult> {
  const parsed = limitsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const guard = await ownerOf(parsed.data.pondId);
  if ("error" in guard) return { ok: false, error: guard.error ?? "failed" };
  const { session, pond } = guard;

  const current = await db().select().from(schema.limits).where(eq(schema.limits.pondId, pond.id));
  const now = new Date();
  for (const next of parsed.data.limits) {
    const before = current.find((c) => c.metric === next.metric);
    if (before && before.min === next.min && before.max === next.max) continue;
    await db()
      .insert(schema.limits)
      .values({ pondId: pond.id, metric: next.metric, min: next.min, max: next.max, updatedAt: now, updatedBy: session.name })
      .onConflictDoUpdate({
        target: [schema.limits.pondId, schema.limits.metric],
        set: { min: next.min, max: next.max, updatedAt: now, updatedBy: session.name },
      });
  }
  return { ok: true };
}

export async function addPond(input: z.input<typeof newPondSchema>): Promise<ActionResult> {
  const parsed = newPondSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const session = await getSession();
  if (!session) return { ok: false, error: "signed_out" };
  if (session.role !== "owner") return { ok: false, error: "not_allowed" };
  if (parsed.data.stockedOn > farmDay(new Date())) return { ok: false, error: "invalid" };

  const [top] = await db()
    .select({ n: max(schema.ponds.number) })
    .from(schema.ponds)
    .where(eq(schema.ponds.farmId, session.farmId));
  const id = crypto.randomUUID();
  const now = new Date();
  await db().transaction(async (tx) => {
    await tx.insert(schema.ponds).values({
      id,
      farmId: session.farmId,
      number: (top?.n ?? 0) + 1,
      name: parsed.data.name || null,
      areaAcres: parsed.data.areaAcres,
      stockedOn: parsed.data.stockedOn,
      seedCount: parsed.data.seedCount,
      updatedAt: now,
      updatedBy: session.name,
    });
    // New ponds start with the default limits. The owner can change each one.
    await tx.insert(schema.limits).values(
      METRICS.map((metric) => ({
        pondId: id,
        metric,
        min: METRIC_SPECS[metric].defaultMin,
        max: METRIC_SPECS[metric].defaultMax,
        updatedAt: now,
      })),
    );
  });
  return { ok: true };
}

/** Harvest closes the crop. The pond moves to the archive with all its history. */
export async function markHarvested(input: z.input<typeof harvestSchema>): Promise<ActionResult> {
  const parsed = harvestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const guard = await ownerOf(parsed.data.pondId);
  if ("error" in guard) return { ok: false, error: guard.error ?? "failed" };
  const now = new Date();
  await db()
    .update(schema.ponds)
    .set({
      status: "harvested",
      harvestedOn: farmDay(now),
      harvestKg: parsed.data.harvestKg,
      updatedAt: now,
      updatedBy: guard.session.name,
    })
    .where(eq(schema.ponds.id, guard.pond.id));
  return { ok: true };
}
