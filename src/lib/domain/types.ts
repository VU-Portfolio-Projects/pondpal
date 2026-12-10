import type { Metric, Slot, TrayResult } from "./metrics";

export type Role = "owner" | "technician";

export interface Me {
  id: string;
  name: string;
  role: Role;
  farmId: string;
  farmName: string;
  village: string;
}

export interface PondRow {
  id: string;
  number: number;
  name: string | null;
  areaAcres: number;
  stockedOn: string;
  seedCount: number;
  status: "active" | "harvested";
  harvestedOn: string | null;
  harvestKg: number | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface LimitRow {
  pondId: string;
  metric: Metric;
  min: number | null;
  max: number | null;
  updatedAt: string;
  updatedBy: string | null;
}

export type MetricValues = Record<Metric, number | null>;

/** One save from one phone. Never edited after it is written. */
export interface ReadingEntry extends MetricValues {
  clientId: string;
  pondId: string;
  day: string;
  slot: Slot;
  touched: Metric[];
  recordedAt: string;
  recordedBy: string;
  recordedByName: string;
}

export interface FeedEntry {
  clientId: string;
  pondId: string;
  day: string;
  meal: number;
  kg: number;
  trayResult: TrayResult;
  recordedAt: string;
  recordedBy: string;
  recordedByName: string;
}
