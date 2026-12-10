"use client";

import { useFormatter, useTranslations } from "next-intl";
import { use, useMemo, useRef, useState } from "react";
import { changedFields, type SlotReading } from "@/lib/domain/merge";
import {
  FEED_SPEC,
  METRICS,
  METRIC_SPECS,
  rangeState,
  SLOTS,
  TRAY_RESULTS,
  type Metric,
  type Slot,
  type TrayResult,
} from "@/lib/domain/metrics";
import { dayOfCulture, farmDay, slotFor } from "@/lib/domain/time";
import type { MetricValues, PondRow } from "@/lib/domain/types";
import { boundsFrom, useLocalSession, useOnline, useSlots, type PondData } from "@/lib/offline/hooks";
import { saveFeed, saveReading } from "@/lib/offline/save";
import { requestSync } from "@/lib/offline/sync-client";
import { useExtras } from "./extras";
import { BackIcon, CheckIcon, WarnIcon } from "./icons";
import { OfflineLink } from "./offline-link";
import { PondGate, useMetricFormat, usePondName } from "./pond-gate";
import { Stepper } from "./stepper";

type Mode = "reading" | "feed";

export function LogScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PondGate pondId={decodeURIComponent(id)}>{(data) => <LogView data={data} />}</PondGate>;
}

function LogView({ data }: { data: PondData & { pond: PondRow } }) {
  const { pond } = data;
  const t = useTranslations("log");
  const tc = useTranslations("common");
  const pondName = usePondName();
  const [mode, setMode] = useState<Mode>("reading");
  // Read the clock once when the form opens, so the day and slot do not jump
  // under the technician's thumb at noon or midnight.
  const [opened] = useState(() => new Date());
  const today = farmDay(opened);
  const name = pondName(pond);

  if (pond.status === "harvested") {
    return (
      <div className="card flex flex-col gap-3" data-testid="log-archived">
        <h1 className="text-[24px]">{t("archivedTitle", { pond: name })}</h1>
        <p className="m-0 soft font-semibold">{t("archivedBody")}</p>
        <OfflineLink href={`/ponds/${pond.id}`} className="btn btn-primary self-start">
          {t("seeHistory")}
        </OfflineLink>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <OfflineLink href={`/ponds/${pond.id}`} className="inline-flex items-center gap-1 font-extrabold text-teal-deep no-underline min-h-[44px] self-start">
          <BackIcon />
          {name}
        </OfflineLink>
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <h1 className="text-[clamp(26px,6.500vw,34px)]">{t("title", { pond: name })}</h1>
          <span className="tag tag-mud num">{tc("dayOfCulture", { doc: dayOfCulture(pond.stockedOn, today) })}</span>
        </div>
      </div>

      <div className="seg" role="group" aria-label={t("what")}>
        <button type="button" className="seg-btn" aria-pressed={mode === "reading"} data-testid="mode-reading" onClick={() => setMode("reading")}>
          {t("modeReading")}
        </button>
        <button type="button" className="seg-btn" aria-pressed={mode === "feed"} data-testid="mode-feed" onClick={() => setMode("feed")}>
          {t("modeFeed")}
        </button>
      </div>

      {mode === "reading" ? (
        <ReadingForm data={data} today={today} defaultSlot={slotFor(opened)} onLogFeed={() => setMode("feed")} />
      ) : (
        <FeedForm data={data} today={today} />
      )}
    </div>
  );
}

function SavedPanel({ pondId, children }: { pondId: string; children?: React.ReactNode }) {
  const t = useTranslations("log");
  const online = useOnline();
  return (
    <div className="card pop flex flex-col gap-3" style={{ borderColor: "var(--ok-ink)", borderWidth: 3 }} role="status" data-testid="saved-panel">
      <div className="flex items-center gap-3" style={{ color: "var(--ok-ink)" }}>
        <span className="grid place-items-center rounded-full" style={{ width: 44, height: 44, background: "var(--ok-tint)", border: "2px solid currentColor", flex: "none" }}>
          <CheckIcon size={22} />
        </span>
        <h2 className="text-[24px]">{t("savedTitle")}</h2>
      </div>
      <p className="m-0 font-semibold">{online ? t("savedOnline") : t("savedOffline")}</p>
      <OfflineLink href={`/ponds/${pondId}`} className="btn btn-primary btn-block" data-testid="see-trend">
        {t("seeTrend")}
      </OfflineLink>
      {children}
    </div>
  );
}

function ReadingForm({
  data,
  today,
  defaultSlot,
  onLogFeed,
}: {
  data: PondData & { pond: PondRow };
  today: string;
  defaultSlot: Slot;
  onLogFeed: () => void;
}) {
  const { pond, limits, readings } = data;
  const t = useTranslations("log");
  const tc = useTranslations("common");
  const tm = useTranslations("metrics");
  const format = useFormatter();
  const fmt = useMetricFormat();
  const session = useLocalSession();
  const { englishMetricNames } = useExtras();
  const slots = useSlots(readings);
  const bounds = useMemo(() => boundsFrom(limits), [limits]);

  const [slot, setSlot] = useState<Slot>(defaultSlot);
  const [edits, setEdits] = useState<Partial<Record<Metric, number>>>({});
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const clientId = useRef<string | null>(null);
  // What was on screen when the form opened. A sync arriving mid-entry must
  // not move the numbers under the technician's thumb.
  const [frozen, setFrozen] = useState<{ slot: Slot; existing: SlotReading | undefined; base: MetricValues } | null>(null);

  const liveExisting = slots.find((s) => s.day === today && s.slot === slot);
  const liveLast = slots[slots.length - 1];
  if (!saved && (frozen === null || frozen.slot !== slot)) {
    const source = liveExisting ?? liveLast;
    const base = {} as MetricValues;
    for (const m of METRICS) base[m] = source?.values[m]?.value ?? METRIC_SPECS[m].start;
    setFrozen({ slot, existing: liveExisting, base });
  }
  if (!frozen) return null;

  const { existing, base } = frozen;
  const value = (m: Metric) => edits[m] ?? base[m] ?? METRIC_SPECS[m].start;
  const touched = METRICS.filter((m) => edits[m] !== undefined && edits[m] !== base[m]);
  const nothingToSave = existing !== undefined && touched.length === 0;
  const lastFrom = existing ?? liveLast;

  async function save() {
    if (!session?.me || nothingToSave) return;
    clientId.current ??= crypto.randomUUID();
    const values = {} as MetricValues;
    for (const m of METRICS) {
      // Correcting a slot that already has a reading sends only the fields
      // that were changed. A first reading sends all five.
      values[m] = existing && !touched.includes(m) ? null : value(m);
    }
    try {
      await saveReading({ clientId: clientId.current, pondId: pond.id, slot, values, touched }, session.me);
      setSaved(true);
      setFailed(false);
      navigator.vibrate?.(40);
      void requestSync();
    } catch {
      setFailed(true);
    }
  }

  if (saved) {
    return (
      <SavedPanel pondId={pond.id}>
        <button type="button" className="btn btn-block" onClick={onLogFeed} data-testid="go-feed">
          {t("logFeedNext")}
        </button>
        <button
          type="button"
          className="btn btn-block"
          onClick={() => {
            clientId.current = null;
            setEdits({});
            setFrozen(null);
            setSaved(false);
          }}
        >
          {t("logAnother")}
        </button>
      </SavedPanel>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="seg" role="group" aria-label={t("slotLabel")}>
        {SLOTS.map((s) => (
          <button
            key={s}
            type="button"
            className="seg-btn"
            aria-pressed={slot === s}
            data-testid={`slot-${s}`}
            onClick={() => {
              setSlot(s);
              setEdits({});
            }}
          >
            {tc(`slot.${s}`)}
          </button>
        ))}
      </div>

      {existing ? (
        <p className="notice m-0" data-testid="slot-exists">
          {t("alreadyLogged", {
            slot: tc(`slot.${slot}`),
            name: existing.values.do?.byName ?? "",
            time: format.dateTime(new Date(existing.lastAt), "time"),
          })}
          {changedFields(existing).length > 0 ? ` ${t("alreadyChanged")}` : ""}
        </p>
      ) : lastFrom ? (
        <p className="m-0 soft font-semibold text-[15px]">{t("prefilled")}</p>
      ) : (
        <p className="m-0 soft font-semibold text-[15px]">{t("firstReading")}</p>
      )}

      <div className="card" style={{ paddingBlock: 4 }}>
        {METRICS.map((m) => {
          const spec = METRIC_SPECS[m];
          const v = value(m);
          const state = rangeState(v, bounds[m]);
          const limit = state === "low" ? bounds[m].min : state === "high" ? bounds[m].max : null;
          const msgId = `msg-${m}`;
          return (
            <div key={m} className="field" data-state={state} data-testid={`field-${m}`}>
              <label htmlFor={`in-${m}`} className="min-w-0">
                <span className="field-name block">{tm(`${m}.name`)}</span>
                <span className="label-sub">
                  {englishMetricNames ? `${englishMetricNames[m]}, ` : ""}
                  {tm(`${m}.unit`)}
                </span>
              </label>
              <Stepper
                id={`in-${m}`}
                value={v}
                onChange={(next) => setEdits((e) => ({ ...e, [m]: next }))}
                step={spec.step}
                decimals={spec.decimals}
                min={spec.hardMin}
                max={spec.hardMax}
                label={`${tm(`${m}.name`)}, ${tm(`${m}.unit`)}`}
                decreaseLabel={t("decrease", { metric: tm(`${m}.name`) })}
                increaseLabel={t("increase", { metric: tm(`${m}.name`) })}
                describedBy={state !== "ok" ? msgId : undefined}
                invalid={state !== "ok"}
              />
              {state !== "ok" && limit !== null ? (
                <p id={msgId} className="field-msg m-0" data-testid={`field-${m}-warning`}>
                  <WarnIcon size={18} />
                  {t(state === "low" ? "belowLimit" : "aboveLimit", { limit: fmt(m, limit) })}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {failed ? (
        <p className="alert m-0" role="alert">
          {t("saveFailed")}
        </p>
      ) : null}

      <div className="savebar">
        <button type="submit" className="btn btn-primary btn-block" disabled={!session?.me || nothingToSave} data-testid="save-reading">
          <span>
            {t("saveReading")}
            {nothingToSave ? <span className="btn-sub">{t("nothingChanged")}</span> : null}
          </span>
        </button>
      </div>
    </form>
  );
}

function FeedForm({ data, today }: { data: PondData & { pond: PondRow }; today: string }) {
  const { pond, feeds } = data;
  const t = useTranslations("log");
  const format = useFormatter();
  const session = useLocalSession();
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [kgEdit, setKgEdit] = useState<number | null>(null);
  const [tray, setTray] = useState<TrayResult | null>(null);
  const clientId = useRef<string | null>(null);
  const [frozen, setFrozen] = useState<{ meal: number; kg: number; todayKg: number } | null>(null);

  if (!saved && frozen === null) {
    const todays = feeds.filter((f) => f.day === today);
    const meal = Math.min(todays.reduce((n, f) => Math.max(n, f.meal), 0) + 1, 8);
    const sorted = [...feeds].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
    const sameMeal = sorted.find((f) => f.meal === meal) ?? sorted[0];
    setFrozen({ meal, kg: sameMeal?.kg ?? FEED_SPEC.start, todayKg: todays.reduce((n, f) => n + f.kg, 0) });
  }
  if (!frozen) return null;
  const kg = kgEdit ?? frozen.kg;

  async function save() {
    if (!session?.me || tray === null || !frozen) return;
    clientId.current ??= crypto.randomUUID();
    try {
      await saveFeed({ clientId: clientId.current, pondId: pond.id, meal: frozen.meal, kg, trayResult: tray }, session.me);
      setSaved(true);
      setFailed(false);
      navigator.vibrate?.(40);
      void requestSync();
    } catch {
      setFailed(true);
    }
  }

  if (saved) {
    return (
      <SavedPanel pondId={pond.id}>
        <button
          type="button"
          className="btn btn-block"
          onClick={() => {
            clientId.current = null;
            setKgEdit(null);
            setTray(null);
            setFrozen(null);
            setSaved(false);
          }}
        >
          {t("logAnotherMeal")}
        </button>
      </SavedPanel>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p className="m-0 soft font-semibold text-[15px]">
        {t("feedToday", { kg: format.number(frozen.todayKg, { maximumFractionDigits: 1 }), meals: frozen.meal - 1 })}
      </p>
      <div className="card" style={{ paddingBlock: 4 }}>
        <div className="field" data-testid="field-feed">
          <label htmlFor="in-feed" className="min-w-0">
            <span className="field-name block">{t("mealN", { n: frozen.meal })}</span>
            <span className="label-sub">{t("feedUnit")}</span>
          </label>
          <Stepper
            id="in-feed"
            value={kg}
            onChange={setKgEdit}
            step={FEED_SPEC.step}
            decimals={FEED_SPEC.decimals}
            min={FEED_SPEC.hardMin}
            max={FEED_SPEC.hardMax}
            label={`${t("mealN", { n: frozen.meal })}, ${t("feedUnit")}`}
            decreaseLabel={t("decrease", { metric: t("feedWord") })}
            increaseLabel={t("increase", { metric: t("feedWord") })}
          />
        </div>
      </div>

      <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
        <legend className="field-name p-0 mb-1">{t("trayQuestion")}</legend>
        <span className="label-sub" style={{ marginTop: -6 }}>{t("trayHint")}</span>
        <div className="seg" role="radiogroup" aria-label={t("trayQuestion")}>
          {TRAY_RESULTS.map((r) => (
            <button key={r} type="button" role="radio" className="seg-btn" aria-checked={tray === r} data-testid={`tray-${r}`} onClick={() => setTray(r)}>
              {t(`tray.${r}`)}
            </button>
          ))}
        </div>
      </fieldset>

      {failed ? (
        <p className="alert m-0" role="alert">
          {t("saveFailed")}
        </p>
      ) : null}

      <div className="savebar">
        <button type="submit" className="btn btn-primary btn-block" disabled={!session?.me || tray === null || kg <= 0} data-testid="save-feed">
          <span>
            {t("saveFeed")}
            {tray === null ? <span className="btn-sub">{t("pickTray")}</span> : null}
          </span>
        </button>
      </div>
    </form>
  );
}
