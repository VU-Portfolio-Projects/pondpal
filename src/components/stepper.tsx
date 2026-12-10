"use client";

import { useEffect, useRef, useState } from "react";
import { clamp, roundTo } from "@/lib/domain/metrics";
import { MinusIcon, PlusIcon } from "./icons";

interface StepperProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  decimals: number;
  min: number;
  max: number;
  /** Read by screen readers: "Dissolved oxygen, mg/L". */
  label: string;
  decreaseLabel: string;
  increaseLabel: string;
  describedBy?: string;
  invalid?: boolean;
}

/**
 * Two 52px buttons instead of the keyboard: wet fingers and gloves cannot hit
 * keyboard keys, and the keyboard hides half the form. Hold a button to keep
 * stepping. The number itself is still a real text field, so a keyboard, a
 * switch device or a screen reader can set it directly (arrow keys step too).
 */
export function Stepper(props: StepperProps) {
  const { value, onChange, step, decimals, min, max } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef(value);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    latest.current = value;
  }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function bump(direction: 1 | -1) {
    const next = clamp(roundTo(latest.current + direction * step, decimals), min, max);
    latest.current = next;
    onChange(next);
  }

  function startHold(direction: 1 | -1) {
    bump(direction);
    let delay = 380;
    const tick = () => {
      bump(direction);
      delay = Math.max(70, delay * 0.82);
      timer.current = window.setTimeout(tick, delay);
    };
    timer.current = window.setTimeout(tick, delay);
  }

  function stopHold() {
    window.clearTimeout(timer.current);
  }

  function commit(text: string) {
    setDraft(null);
    const parsed = Number(text.replace(",", "."));
    if (text.trim() === "" || !Number.isFinite(parsed)) return;
    onChange(clamp(roundTo(parsed, decimals), min, max));
  }

  function pointerDown(e: React.PointerEvent<HTMLButtonElement>, direction: 1 | -1) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    startHold(direction);
  }

  // Keyboard and assistive tech fire click without a pointer (detail 0).
  function click(e: React.MouseEvent<HTMLButtonElement>, direction: 1 | -1) {
    if (e.detail === 0) bump(direction);
  }

  return (
    <div className="stepper">
      <button type="button" className="step-btn" aria-label={props.decreaseLabel} disabled={value <= min} data-testid={`${props.id}-minus`} onPointerDown={(e) => pointerDown(e, -1)} onPointerUp={() => stopHold()} onPointerCancel={() => stopHold()} onPointerLeave={() => stopHold()} onContextMenu={(e) => e.preventDefault()} onClick={(e) => click(e, -1)}>
        <MinusIcon />
      </button>
      <input
        id={props.id}
        className="step-value"
        data-testid={`${props.id}-value`}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        role="spinbutton"
        aria-label={props.label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-invalid={props.invalid || undefined}
        aria-describedby={props.describedBy}
        value={draft ?? value.toFixed(decimals)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setDraft(null);
            bump(1);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setDraft(null);
            bump(-1);
          } else if (e.key === "Enter") {
            e.preventDefault();
            commit(e.currentTarget.value);
          }
        }}
      />
      <button type="button" className="step-btn" aria-label={props.increaseLabel} disabled={value >= max} data-testid={`${props.id}-plus`} onPointerDown={(e) => pointerDown(e, 1)} onPointerUp={() => stopHold()} onPointerCancel={() => stopHold()} onPointerLeave={() => stopHold()} onContextMenu={(e) => e.preventDefault()} onClick={(e) => click(e, 1)}>
        <PlusIcon />
      </button>
    </div>
  );
}
