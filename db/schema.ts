import {
  bigserial,
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const farms = pgTable("farms", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  village: text("village").notNull(),
  /** Changes every time the demo data is rebuilt, so phones know to start over. */
  seedEpoch: text("seed_epoch").notNull().default("0"),
  /** Farm-local day (Asia/Kolkata) the demo readings were last rebuilt for. */
  seededDay: date("seeded_day"),
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  farmId: text("farm_id")
    .notNull()
    .references(() => farms.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role", { enum: ["owner", "technician"] }).notNull(),
});

export const ponds = pgTable("ponds", {
  id: text("id").primaryKey(),
  farmId: text("farm_id")
    .notNull()
    .references(() => farms.id, { onDelete: "cascade" }),
  /** Position on the farm: "Pond 3". Shown in the reader's language. */
  number: integer("number").notNull(),
  /** Optional name the owner typed. */
  name: text("name"),
  areaAcres: real("area_acres").notNull(),
  stockedOn: date("stocked_on").notNull(),
  seedCount: integer("seed_count").notNull(),
  status: text("status", { enum: ["active", "harvested"] }).notNull().default("active"),
  harvestedOn: date("harvested_on"),
  harvestKg: real("harvest_kg"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text("updated_by"),
});

/**
 * Append-only. A row is one save from one phone. Two technicians saving the
 * same pond, day and slot produce two rows; the app folds them per field
 * (see src/lib/domain/merge.ts). `client_id` is made on the phone, so a retry
 * after a timeout can never store the entry twice.
 */
export const readings = pgTable(
  "readings",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    pondId: text("pond_id")
      .notNull()
      .references(() => ponds.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull().unique(),
    day: date("day").notNull(),
    slot: text("slot", { enum: ["am", "pm"] }).notNull(),
    do: real("do"),
    ph: real("ph"),
    salinity: real("salinity"),
    temp: real("temp"),
    ammonia: real("ammonia"),
    /** Metrics the technician actually changed on the form. */
    touched: jsonb("touched").$type<string[]>().notNull().default([]),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    recordedBy: text("recorded_by").notNull(),
    recordedByName: text("recorded_by_name").notNull(),
  },
  (t) => [index("readings_pond_day_idx").on(t.pondId, t.day)],
);

export const feeds = pgTable(
  "feeds",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    pondId: text("pond_id")
      .notNull()
      .references(() => ponds.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull().unique(),
    day: date("day").notNull(),
    meal: integer("meal").notNull(),
    kg: real("kg").notNull(),
    trayResult: text("tray_result", { enum: ["empty", "some", "lots"] }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    recordedBy: text("recorded_by").notNull(),
    recordedByName: text("recorded_by_name").notNull(),
  },
  (t) => [index("feeds_pond_day_idx").on(t.pondId, t.day)],
);

export const limits = pgTable(
  "limits",
  {
    pondId: text("pond_id")
      .notNull()
      .references(() => ponds.id, { onDelete: "cascade" }),
    metric: text("metric").notNull(),
    min: real("min"),
    max: real("max"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedBy: text("updated_by"),
  },
  (t) => [primaryKey({ columns: [t.pondId, t.metric] })],
);
