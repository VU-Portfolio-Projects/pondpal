# PondPal

A shrimp pond log for technicians and farm owners around Nellore: readings and feed are saved on the phone with no signal, synced when the network returns, and charted against the limits the farm set. English by default, Telugu available.

**Live demo:** https://pondpal-farm.vercel.app

No signup and no password. On the start page press **Try the demo** and enter as the pond technician (Ravi) or the farm owner (Srinivasa Rao). The demo farm has 4 ponds and 60 days of readings, and is rebuilt every night.

## 60-second demo

1. Open the live demo and enter as pond technician. The farm has 4 ponds; Pond 3 already shows an oxygen alert.
2. Turn on airplane mode (or DevTools, Network, Offline).
3. Open Pond 3, press Log, lower the oxygen one step and save. It saves at once and the chip at the top says **1 waiting**.
4. Turn the network back on. The chip changes to **All synced** by itself.
5. Open the trend. The new point is the last one on the chart, under the dashed limit line, and the alert is shown.

`pnpm test:e2e` walks exactly these five steps in a real browser with offline emulation.

Screenshots: not added yet. The demo video is recorded separately.

## The problem

Nellore is one of Andhra Pradesh's main shrimp belts. Technicians write dissolved oxygen, pH, salinity, feed and check-tray results in notebooks or WhatsApp messages, so a slow slide in oxygen stays invisible until a crop goes wrong. Feed is the largest running cost and overfeeding is easy to miss on paper. And the ponds sit where mobile data drops out, so an app that needs the network at the moment of entry does not get used.

PondPal is built around that moment at the bund: wet hands, bright sun, no signal, twenty seconds.

- **Pond technician** logs a reading with big plus and minus buttons, in English or Telugu, and never waits for the network.
- **Farm owner** sees every pond's day of culture, feed total, estimated FCR and alerts from town.

## Key decisions and why

**The phone's database is the source of truth for the screens.** The log form and the pond page read from IndexedDB (Dexie), never from the network. That is why they look and behave the same in airplane mode, and why a reading saved one second ago is already on the chart. The server is a sync target, not a dependency.

**Saving is one local transaction.** A save writes the reading and an outbox item together (`src/lib/offline/save.ts`). There is no "saving" spinner because nothing remote is involved.

**Append-only entries with a client-made id.** Every reading and feed row carries a `client_id` generated on the phone, with a unique index on the server. A retry after a timeout, a double tap, or the page and the service worker both sending at once can never store an entry twice: `/api/sync` inserts with `ON CONFLICT DO NOTHING` and still reports the entry as accepted so the phone clears it.

**One round trip does push and pull.** `/api/sync` takes a batch from the outbox and returns everything stored since the phone's cursor. Fewer requests on a weak connection, and one code path to test.

**Sync triggers that do not depend on one browser feature.** Background Sync exists on Chromium for Android and not on iOS Safari. So the app also syncs on open, on the `online` event, when it returns to the foreground, and every 20 seconds while entries are waiting. Background Sync is an extra, handled in the service worker with the same `flushOutbox` function.

**Last write per field, with the author kept.** Two technicians can save the same pond, day and slot while both are offline. Nothing is overwritten: both rows are stored, and the slot shown to the farm is a fold of them (`src/lib/domain/merge.ts`). For each field the latest save that actually changed that field wins; a value that was only carried over from the prefill never beats a measured one. The history shows "pH changed by Suresh, 6:55 am".

**Limits are the farm's settings, never advice.** PondPal ships starting numbers so charts are useful on day one, labels them as the owner's to change, and reports only the fact of a crossing: "Oxygen below your limit. 3.9 mg/L, under the 4.0 you set." It never tells a farmer what to do about it. Estimated FCR is labelled as an estimate with its three assumptions on screen.

**A real service worker, built with Serwist.** The production build uses webpack (`next build --webpack`), which is what Serwist's Next plugin needs. The worker (`src/sw/index.ts`) precaches the build's static files, answers page requests network-first with a 4-second fallback to the saved copy, and never caches `/api`. After each sync the app saves the pond list, every pond page and every log form into the page cache, so a cold start in airplane mode works even for a pond that was never opened.

**Neon Postgres on Vercel, with Drizzle.** One Neon database per project, added through the Vercel Marketplace; the app connects with `pg` and one small pool per function instance (`src/lib/server/db.ts`). Migrations live in `drizzle/` and are applied with `pnpm db:migrate` before a deploy, never from the build. Sign-in is a signed, http-only cookie (HMAC-SHA256 with Web Crypto), checked where data is read: the overview's Server Component, every Server Action and `/api/sync`. There is no `proxy.ts`: the pond pages are static frames with no farm data in them, so there is nothing for a proxy to guard.

**Hand-written SVG charts.** A trend chart here is one line, a shaded band and a dashed limit. A chart library would be heavier than the feature, and harder to make keyboard-reachable and exact about the band.

## Architecture

| Route | What it does |
|---|---|
| `/[locale]` | Start page with the one-click demo. `en` is the default language, `te` the other. |
| `/[locale]/ponds` | Owner overview. Server Components; each pond card awaits its own query inside its own `<Suspense>`, so cards stream in one by one. Feed totals, estimated FCR, alerts. |
| `/[locale]/ponds/[id]` | Trends and history. The server sends a static frame; charts, alerts and history are drawn on the phone from IndexedDB. Limits editor and harvest for the owner. |
| `/[locale]/ponds/[id]/log` | Entry form for water readings and feed. Writes to IndexedDB first. |
| `/api/sync` | Route handler. Zod-validated batch in, idempotent by `client_id`, changes since the cursor out. |
| `src/sw/index.ts` | Service worker (Serwist): app shell and page cache, Background Sync. |
| `/api/reset-demo` | Private function on a Vercel static schedule (`vercel.json`, 00:05 Asia/Kolkata): rebuilds the demo farm nightly. Only the scheduler can call it. The same reset also runs on the first demo sign-in of the day and from the menu. |

```
 Log form ──save──▶ IndexedDB (Dexie)
                     ├─ readings / feeds ──▶ pond page, charts, alerts (always from here)
                     └─ outbox ──▶ sync engine ──POST /api/sync──▶ Postgres
                                     ▲   (on open, `online`,        │  unique client_id
                                     │    foreground, 20s retry,    │  append-only rows
                                     │    Background Sync)          ▼
                                     └──── rows since cursor ◀── readings, feeds, ponds, limits

 Service worker: static files precached · pages network-first, saved copy when offline
 Owner overview: Server Components ──▶ Postgres (streamed per pond)
```

Data model (`db/schema.ts`):

```
farms     (id, name, village, seed_epoch, seeded_day)
users     (id, farm_id, name, role: owner|technician)
ponds     (id, farm_id, number, name?, area_acres, stocked_on, seed_count,
           status: active|harvested, harvested_on?, harvest_kg?, updated_at, updated_by)
readings  (id, pond_id, client_id UNIQUE, day, slot: am|pm,
           do, ph, salinity, temp, ammonia, touched[],
           recorded_at, synced_at, recorded_by, recorded_by_name)
feeds     (id, pond_id, client_id UNIQUE, day, meal, kg, tray_result,
           recorded_at, synced_at, recorded_by, recorded_by_name)
limits    (pond_id, metric, min, max, updated_at, updated_by)
```

`seed_epoch` changes whenever the demo farm is rebuilt. A phone holding the old copy sees a different epoch on its next sync, drops what it downloaded, keeps its unsent entries, and pulls the farm again.

## UX details worth noticing

- **Steppers, not a keyboard.** 52px plus and minus buttons, hold to keep stepping. The number is still a real text field with spinbutton semantics, so a keyboard or screen reader can set it directly.
- **Prefilled from the last reading**, so a normal morning is one or two taps and Save.
- **Out of range turns red before saving**, with an icon and the words "Below your limit of 4.0", not colour alone.
- **The sync chip is on every farm screen**: Saved on phone with the count waiting, Syncing, All synced. Each state has its own icon.
- **Sign-out warns about unsent entries** and offers to send them first, because signing out clears the phone.
- **Sunlight theme.** Pure white, near-black ink, 2px solid lines, weights of 700 and 800, and every text colour at 7:1 or better. Atkinson Hyperlegible for Latin and digits; Noto Sans Telugu is loaded only on Telugu pages. Dark mode is designed separately for the pre-dawn check.
- **English by default, Telugu available** from the start page and the menu. Each language shows only itself. The choice is remembered in a cookie, so `/` and the installed app open in the language last used. In Telugu, numbers use Indian grouping (2,40,000) and dates use Telugu month names. All Telugu text lives in `messages/te.json`.
- **Offline is a designed state everywhere**: the overview says which copy it is showing and from when; owner-only actions that need the server say "Needs signal" instead of failing.
- **Charts** can be explored by touch or with the arrow keys, and the history table below carries the same numbers.
- Works at 360px wide with no sideways scroll, respects reduced motion, has custom 404 and error pages, and is installable (manifest, icons, maskable icon).

## What I'd build next

- Voice entry in Telugu for readings.
- A weekly summary page for the owner.
- A feed suggestion from the biomass estimate and tray results, shown as a calculation the owner can inspect.
- Sampling entries (average body weight from a cast net), so FCR stops being an estimate mid-crop.
- A separate demo farm per visitor, so two people trying the demo at once do not see each other's entries.
- Real accounts: phone-number sign-in for technicians, one farm per owner.

## Run locally

Needs Node 20 or newer, pnpm, and a Postgres database (Docker is simplest).

```bash
pnpm install
docker run -d --name pondpal-pg -e POSTGRES_PASSWORD=local -e POSTGRES_DB=pondpal -p 127.0.0.1:5443:5432 postgres:17

# Both files are git-ignored. Next.js reads them ahead of .env.local, so local runs never touch production.
echo "DATABASE_URL=postgres://postgres:local@127.0.0.1:5443/pondpal" > .env.development.local
cp .env.development.local .env.production.local
echo "SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")" >> .env.production.local

DATABASE_URL=postgres://postgres:local@127.0.0.1:5443/pondpal pnpm db:migrate
pnpm dev            # http://localhost:3000, no service worker in dev; the demo farm is built on first sign-in
```

The service worker exists only in a production build (`next build --webpack`, which Serwist's Next plugin needs):

```bash
pnpm build
pnpm exec next start -p 3311
```

Checks:

```bash
pnpm check        # lint, typecheck, unit tests, production build, then the Playwright suite on it
PW_BASE_URL=https://pondpal-farm.vercel.app pnpm test:e2e    # the same browser tests against the live site
```

## Deploy (Vercel)

The repository is not connected to Vercel; pushing does not deploy. `SESSION_SECRET` is set on the Vercel project for production, preview and development, and the Neon integration sets `DATABASE_URL`.

```bash
npx vercel env pull .env.local --yes
node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate    # production migrations, from the laptop
npx vercel deploy --prod
```
