"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { saveLimits } from "@/app/actions";
import { METRICS, METRIC_SPECS, type Bounds, type Metric } from "@/lib/domain/metrics";
import type { LimitRow } from "@/lib/domain/types";
import { useOnline } from "@/lib/offline/hooks";
import { syncNow } from "@/lib/offline/sync-client";
import { useExtras } from "./extras";
import { useMetricFormat } from "./pond-gate";

type Draft = Record<Metric, { min: string; max: string }>;

function toDraft(bounds: Record<Metric, Bounds>): Draft {
  const out = {} as Draft;
  for (const m of METRICS) {
    out[m] = { min: bounds[m].min?.toString() ?? "", max: bounds[m].max?.toString() ?? "" };
  }
  return out;
}

function parse(text: string): number | null | "bad" {
  if (text.trim() === "") return null;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : "bad";
}

/**
 * The farm's own limits for one pond. PondPal ships starting numbers so the
 * charts are not empty on day one, and says plainly that they are the owner's
 * to change. Nothing on this screen recommends a value.
 */
export function LimitsEditor({
  pondId,
  bounds,
  rows,
  canEdit,
}: {
  pondId: string;
  bounds: Record<Metric, Bounds>;
  rows: LimitRow[];
  canEdit: boolean;
}) {
  const t = useTranslations("limits");
  const tm = useTranslations("metrics");
  const format = useFormatter();
  const fmt = useMetricFormat();
  const online = useOnline();
  const { englishMetricNames } = useExtras();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(bounds));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "invalid" | "failed">("idle");

  async function save() {
    const limits: { metric: Metric; min: number | null; max: number | null }[] = [];
    for (const m of METRICS) {
      const min = parse(draft[m].min);
      const max = parse(draft[m].max);
      const spec = METRIC_SPECS[m];
      const outside = (v: number | null) => v !== null && (v < spec.hardMin || v > spec.hardMax);
      if (min === "bad" || max === "bad" || outside(min) || outside(max) || (min !== null && max !== null && min >= max)) {
        setStatus("invalid");
        return;
      }
      limits.push({ metric: m, min, max });
    }
    setStatus("saving");
    try {
      const result = await saveLimits({ pondId, limits });
      if (!result.ok) {
        setStatus(result.error === "invalid" ? "invalid" : "failed");
        return;
      }
      await syncNow();
      setStatus("saved");
      setEditing(false);
    } catch {
      setStatus("failed");
    }
  }

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="limits-title" data-testid="limits">
      <div>
        <h2 id="limits-title" className="text-[22px]">
          {t("title")}
        </h2>
        <p className="m-0 soft font-semibold">{canEdit ? t("ownerNote") : t("techNote")}</p>
      </div>

      <ul className="list-none p-0 m-0">
        {METRICS.map((m) => {
          const row = rows.find((r) => r.metric === m);
          const b = bounds[m];
          return (
            <li key={m} className="py-3 border-b-2 border-line-soft last:border-b-0 flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <b className="text-[17px]">{tm(`${m}.name`)}</b>
                  <span className="label-sub">
                    {englishMetricNames ? `${englishMetricNames[m]}, ` : ""}
                    {tm(`${m}.unit`)}
                  </span>
                </div>
                {!editing ? (
                  <span className="num font-extrabold text-[18px]" data-testid={`limit-${m}`}>
                    {b.min !== null && b.max !== null
                      ? t("between", { min: fmt(m, b.min), max: fmt(m, b.max) })
                      : b.min !== null
                        ? t("atLeast", { min: fmt(m, b.min) })
                        : b.max !== null
                          ? t("atMost", { max: fmt(m, b.max) })
                          : t("none")}
                  </span>
                ) : null}
              </div>
              {editing ? (
                <div className="grid grid-cols-2 gap-2">
                  {(["min", "max"] as const).map((side) => (
                    <label key={side} className="flex flex-col gap-1 font-bold text-[15px]">
                      {t(side)}
                      <input
                        className="input num"
                        inputMode="decimal"
                        placeholder={t("noLimit")}
                        data-testid={`limit-${m}-${side}`}
                        value={draft[m][side]}
                        onChange={(e) => {
                          const value = e.currentTarget.value;
                          setStatus("idle");
                          setDraft((d) => ({ ...d, [m]: { ...d[m], [side]: value } }));
                        }}
                      />
                    </label>
                  ))}
                </div>
              ) : row?.updatedBy ? (
                <span className="soft font-semibold text-[14.5px]" data-testid={`limit-${m}-by`}>
                  {t("changedBy", { name: row.updatedBy, date: format.dateTime(new Date(row.updatedAt), "day") })}
                </span>
              ) : (
                <span className="soft font-semibold text-[14.5px]">{t("starting")}</span>
              )}
            </li>
          );
        })}
      </ul>

      {status === "invalid" ? (
        <p className="alert m-0" role="alert">
          {t("invalid")}
        </p>
      ) : null}
      {status === "failed" ? (
        <p className="alert m-0" role="alert">
          {t("failed")}
        </p>
      ) : null}
      {status === "saved" ? (
        <p className="notice notice-ok m-0" role="status">
          {t("saved")}
        </p>
      ) : null}

      {canEdit ? (
        editing ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                setEditing(false);
                setStatus("idle");
              }}
            >
              {t("cancel")}
            </button>
            <button type="button" className="btn btn-primary btn-small" disabled={status === "saving" || !online} onClick={() => void save()} data-testid="limits-save">
              {status === "saving" ? t("saving") : t("save")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-small self-start"
            disabled={!online}
            data-testid="limits-edit"
            onClick={() => {
              setDraft(toDraft(bounds));
              setStatus("idle");
              setEditing(true);
            }}
          >
            <span>
              {t("edit")}
              {!online ? <span className="btn-sub">{t("needsSignal")}</span> : null}
            </span>
          </button>
        )
      ) : null}
    </section>
  );
}
