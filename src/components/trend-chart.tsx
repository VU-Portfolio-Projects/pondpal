"use client";

import { useId, useMemo, useState } from "react";
import type { Bounds } from "@/lib/domain/metrics";

export interface TrendPoint {
  /** Milliseconds: where the point sits in time. */
  t: number;
  value: number;
  /** Outside the farm's limit. */
  out: boolean;
  /** Still only on this phone. */
  pending: boolean;
  /** Shown in the tooltip: "10 Dec, morning". */
  label: string;
}

interface TrendChartProps {
  testId: string;
  title: string;
  points: TrendPoint[];
  bounds: Bounds;
  from: number;
  to: number;
  formatValue: (v: number) => string;
  formatDay: (t: number) => string;
  /** One sentence for screen readers describing the latest value. */
  summary: string;
  outLabel: string;
  pendingLabel: string;
}

const W = 340;
const H = 190;
const PAD = { top: 14, right: 40, bottom: 26, left: 34 };

/**
 * One metric over time. The shaded band is the farm's safe range, drawn behind
 * the line; each limit is a dashed line with its number at the right edge.
 * The line is always pond teal. Red is used only for readings outside the
 * limit, and those points are also larger and ringed, so the signal does not
 * depend on telling red from teal.
 */
export function TrendChart(props: TrendChartProps) {
  const { points, bounds, from, to } = props;
  const [active, setActive] = useState<number | null>(null);
  const tipId = useId();

  const scale = useMemo(() => {
    const values = points.map((p) => p.value);
    if (bounds.min !== null) values.push(bounds.min);
    if (bounds.max !== null) values.push(bounds.max);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = 0;
      hi = 1;
    }
    const pad = Math.max((hi - lo) * 0.18, Math.abs(hi) * 0.02, 0.05);
    lo -= pad;
    hi += pad;
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const span = Math.max(to - from, 1);
    return {
      lo,
      hi,
      x: (t: number) => PAD.left + ((t - from) / span) * innerW,
      y: (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * innerH,
    };
  }, [points, bounds.min, bounds.max, from, to]);

  const top = PAD.top;
  const bottom = H - PAD.bottom;
  const left = PAD.left;
  const right = W - PAD.right;

  const bandTop = bounds.max !== null ? scale.y(bounds.max) : top;
  const bandBottom = bounds.min !== null ? scale.y(bounds.min) : bottom;
  const hasBand = bounds.min !== null || bounds.max !== null;

  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${scale.x(p.t).toFixed(1)},${scale.y(p.value).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const current = active !== null ? points[active] : undefined;

  function nearest(clientX: number, svg: SVGSVGElement): number | null {
    if (points.length === 0) return null;
    const box = svg.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * W;
    let best = 0;
    let bestDistance = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(scale.x(p.t) - x);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    return best;
  }

  const ticks = [scale.lo + (scale.hi - scale.lo) * 0.12, (scale.lo + scale.hi) / 2, scale.hi - (scale.hi - scale.lo) * 0.12];

  return (
    <figure className="m-0 relative" data-testid={props.testId} data-points={points.length}>
      <figcaption className="sr-only">
        {props.title}. {props.summary}
      </figcaption>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${props.title}. ${props.summary}`}
        aria-describedby={current ? tipId : undefined}
        tabIndex={0}
        onPointerMove={(e) => setActive(nearest(e.clientX, e.currentTarget))}
        onPointerDown={(e) => setActive(nearest(e.clientX, e.currentTarget))}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (points.length === 0) return;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            setActive((a) => Math.max(0, (a ?? points.length) - 1));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            setActive((a) => Math.min(points.length - 1, (a ?? -1) + 1));
          } else if (e.key === "Escape") {
            setActive(null);
          }
        }}
      >
        {/* safe band, behind everything */}
        {hasBand ? (
          <rect x={left} y={bandTop} width={right - left} height={Math.max(bandBottom - bandTop, 0)} fill="var(--teal)" fillOpacity="0.14" data-testid={`${props.testId}-band`} />
        ) : null}

        {ticks.map((v) => (
          <g key={v}>
            <line x1={left} x2={right} y1={scale.y(v)} y2={scale.y(v)} stroke="var(--line-soft)" strokeWidth="1" />
            <text x={left - 6} y={scale.y(v) + 4} textAnchor="end" fontSize="11.5">
              {props.formatValue(v)}
            </text>
          </g>
        ))}

        {([bounds.min, bounds.max] as const).map((limit, i) =>
          limit === null ? null : (
            <g key={i} data-testid={`${props.testId}-limit`}>
              <line x1={left} x2={right} y1={scale.y(limit)} y2={scale.y(limit)} stroke="var(--teal-deep)" strokeWidth="2" strokeDasharray="6 5" />
              <text x={right + 5} y={scale.y(limit) + 4} fontSize="12.5" style={{ fill: "var(--teal-deep)", fontWeight: 800 }}>
                {props.formatValue(limit)}
              </text>
            </g>
          ),
        )}

        <text x={left} y={H - 6} fontSize="11.5">
          {props.formatDay(from)}
        </text>
        <text x={right} y={H - 6} fontSize="11.5" textAnchor="end">
          {props.formatDay(to)}
        </text>

        {points.length > 1 ? (
          <path d={path} fill="none" stroke="var(--teal)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        ) : null}

        {points.map((p, i) =>
          p.out || p.pending || p === last || points.length < 12 ? (
            <circle
              key={`${p.t}-${i}`}
              cx={scale.x(p.t)}
              cy={scale.y(p.value)}
              r={p === last ? 6 : p.out ? 4.5 : 3.5}
              fill={p.out ? "var(--danger)" : "var(--teal)"}
              stroke="var(--surface)"
              strokeWidth="2"
              data-testid={p === last ? `${props.testId}-latest` : undefined}
              data-value={p.value}
              data-out={p.out}
              data-pending={p.pending}
            />
          ) : null,
        )}
        {last?.out ? (
          <circle cx={scale.x(last.t)} cy={scale.y(last.value)} r="10" fill="none" stroke="var(--danger)" strokeWidth="2" />
        ) : null}

        {current ? (
          <g pointerEvents="none">
            <line x1={scale.x(current.t)} x2={scale.x(current.t)} y1={top} y2={bottom} stroke="var(--ink)" strokeWidth="1.5" />
            <circle cx={scale.x(current.t)} cy={scale.y(current.value)} r="6" fill={current.out ? "var(--danger)" : "var(--teal)"} stroke="var(--surface)" strokeWidth="2.5" />
          </g>
        ) : null}
      </svg>
      {current ? (
        <div
          id={tipId}
          role="status"
          className="chart-tip"
          style={
            scale.x(current.t) > W / 2
              ? { right: `${100 - (scale.x(current.t) / W) * 100 + 3}%` }
              : { left: `${(scale.x(current.t) / W) * 100 + 3}%` }
          }
        >
          <span className="num">{props.formatValue(current.value)}</span> · {current.label}
          {current.out ? <><br />{props.outLabel}</> : null}
          {current.pending ? <><br />{props.pendingLabel}</> : null}
        </div>
      ) : null}
    </figure>
  );
}
