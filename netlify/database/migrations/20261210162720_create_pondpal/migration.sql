CREATE TABLE "farms" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"village" text NOT NULL,
	"seed_epoch" text DEFAULT '0' NOT NULL,
	"seeded_day" date
);
--> statement-breakpoint
CREATE TABLE "feeds" (
	"id" bigserial PRIMARY KEY,
	"pond_id" text NOT NULL,
	"client_id" text NOT NULL UNIQUE,
	"day" date NOT NULL,
	"meal" integer NOT NULL,
	"kg" real NOT NULL,
	"tray_result" text NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_by" text NOT NULL,
	"recorded_by_name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "limits" (
	"pond_id" text,
	"metric" text,
	"min" real,
	"max" real,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "limits_pkey" PRIMARY KEY("pond_id","metric")
);
--> statement-breakpoint
CREATE TABLE "ponds" (
	"id" text PRIMARY KEY,
	"farm_id" text NOT NULL,
	"number" integer NOT NULL,
	"name" text,
	"area_acres" real NOT NULL,
	"stocked_on" date NOT NULL,
	"seed_count" integer NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"harvested_on" date,
	"harvest_kg" real,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "readings" (
	"id" bigserial PRIMARY KEY,
	"pond_id" text NOT NULL,
	"client_id" text NOT NULL UNIQUE,
	"day" date NOT NULL,
	"slot" text NOT NULL,
	"do" real,
	"ph" real,
	"salinity" real,
	"temp" real,
	"ammonia" real,
	"touched" jsonb DEFAULT '[]' NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_by" text NOT NULL,
	"recorded_by_name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY,
	"farm_id" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "feeds_pond_day_idx" ON "feeds" ("pond_id","day");--> statement-breakpoint
CREATE INDEX "readings_pond_day_idx" ON "readings" ("pond_id","day");--> statement-breakpoint
ALTER TABLE "feeds" ADD CONSTRAINT "feeds_pond_id_ponds_id_fkey" FOREIGN KEY ("pond_id") REFERENCES "ponds"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "limits" ADD CONSTRAINT "limits_pond_id_ponds_id_fkey" FOREIGN KEY ("pond_id") REFERENCES "ponds"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ponds" ADD CONSTRAINT "ponds_farm_id_farms_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "readings" ADD CONSTRAINT "readings_pond_id_ponds_id_fkey" FOREIGN KEY ("pond_id") REFERENCES "ponds"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_farm_id_farms_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE;