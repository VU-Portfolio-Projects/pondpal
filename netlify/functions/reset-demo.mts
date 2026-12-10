import type { Config } from "@netlify/functions";
import { resetDemo } from "../../src/lib/server/seed";

/**
 * Rebuilds the demo farm every night at 00:05 India time (18:35 UTC), so a
 * visitor never opens a farm someone else filled with test entries, and the
 * 60 days of readings always end yesterday.
 */
export default async function handler() {
  const result = await resetDemo();
  console.log(`PondPal demo reset: ${result.readings} readings, ${result.feeds} feeds, epoch ${result.epoch}`);
  return new Response("ok");
}

export const config: Config = {
  schedule: "35 18 * * *",
};
