"use client";

import { useState } from "react";

export interface FeedBar {
  day: string;
  kg: number;
  label: string;
}

const W = 340;
const H = 130;
const PAD = { top: 10, right: 6, bottom: 24, left: 34 };

/** Feed per day as thin bars. One measure, one axis, starting at zero. */
export function FeedChart({
  bars,
  title,
  formatKg,
  firstLabel,
  lastLabel,
}: {
  bars: FeedBar[];
  title: string;
  formatKg: (kg: number) => string;
  firstLabel: string;
  lastLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.kg), 1);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(bars.length, 1);
  const barW = Math.max(2, Math.min(14, slot - 2));
  const y = (kg: number) => PAD.top + (1 - kg / max) * innerH;
  const current = active !== null ? bars[active] : undefined;

  function pick(clientX: number, svg: SVGSVGElement) {
    const box = svg.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * W - PAD.left;
    const i = Math.floor(x / slot);
    setActive(i >= 0 && i < bars.length ? i : null);
  }

  return (
    <figure className="m-0 relative" data-testid="feed-chart">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={title}
        tabIndex={0}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? bars.length) - 1));
          if (e.key === "ArrowRight") setActive((a) => Math.min(bars.length - 1, (a ?? -1) + 1));
        }}
      >
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line-soft)" strokeWidth="1" />
            <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize="11.5">
              {Math.round(v)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const h = Math.max(innerH - (y(b.kg) - PAD.top), 0);
          return (
            <rect
              key={b.day}
              x={PAD.left + i * slot + (slot - barW) / 2}
              y={y(b.kg)}
              width={barW}
              height={h}
              rx={Math.min(3, barW / 2, h / 2)}
              fill={active === i ? "var(--ink)" : "var(--mud)"}
            />
          );
        })}
        <text x={PAD.left} y={H - 6} fontSize="11.5">
          {firstLabel}
        </text>
        <text x={W - PAD.right} y={H - 6} fontSize="11.5" textAnchor="end">
          {lastLabel}
        </text>
      </svg>
      {current && active !== null ? (
        <div
          role="status"
          className="chart-tip"
          style={active > bars.length / 2 ? { right: `${100 - ((PAD.left + active * slot) / W) * 100}%` } : { left: `${((PAD.left + (active + 1) * slot) / W) * 100}%` }}
        >
          <span className="num">{formatKg(current.kg)}</span> · {current.label}
        </div>
      ) : null}
    </figure>
  );
}
