import { handleSchedule } from "@vercel/schedules";
import { resetDemoUnlessRecent } from "@/lib/server/seed";

/**
 * Rebuilds the demo farm every night at 00:05 India time (the `reset-demo`
 * schedule in vercel.json), so a visitor never opens a farm someone else
 * filled with test entries, and the 60 days of readings always end yesterday.
 *
 * This function has the `schedule/v1beta` trigger, so only Vercel's scheduler
 * can call it. The reset is idempotent and skipped if one ran in the last
 * minute, so a repeated delivery does no harm.
 */
export const POST = handleSchedule(async (metadata) => {
  const ran = await resetDemoUnlessRecent();
  console.log(`PondPal demo reset (${metadata.name}, ${metadata.scheduledAt.toISOString()}): ${ran ? "done" : "skipped, reset less than a minute ago"}`);
});
