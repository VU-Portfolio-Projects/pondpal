/**
 * Estimated FCR while the crop is still in the water.
 *
 * Real FCR is feed divided by harvested weight, and only the harvest gives
 * that. Until then PondPal shows an estimate from three plain assumptions,
 * and says so on screen:
 *   - average body weight follows a typical vannamei growth curve by day of culture
 *   - survival falls in a straight line to 80% by day 120
 *   - the seed count entered at stocking is right
 */
export function estimatedBodyWeightG(doc: number): number {
  return 0.012 * Math.max(doc, 1) ** 1.6;
}

export function estimatedSurvival(doc: number): number {
  return 1 - 0.2 * (Math.min(Math.max(doc, 0), 120) / 120);
}

export function estimatedBiomassKg(seedCount: number, doc: number): number {
  return (seedCount * estimatedSurvival(doc) * estimatedBodyWeightG(doc)) / 1000;
}

/** Returns null while the number would be meaningless (first weeks, no feed). */
export function estimatedFcr(feedKg: number, seedCount: number, doc: number): number | null {
  if (doc < 20 || feedKg <= 0) return null;
  const biomass = estimatedBiomassKg(seedCount, doc);
  if (biomass <= 0) return null;
  return feedKg / biomass;
}

export function actualFcr(feedKg: number, harvestKg: number | null): number | null {
  if (!harvestKg || harvestKg <= 0 || feedKg <= 0) return null;
  return feedKg / harvestKg;
}
