"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Metric } from "@/lib/domain/metrics";

export interface Extras {
  /** Each language's name written in that language, for the switcher. */
  languageNames: Record<string, string>;
  /** English metric names shown under the Telugu ones. Null when the page is in English. */
  englishMetricNames: Record<Metric, string> | null;
}

const ExtrasContext = createContext<Extras>({ languageNames: {}, englishMetricNames: null });

export function ExtrasProvider({ value, children }: { value: Extras; children: ReactNode }) {
  return <ExtrasContext.Provider value={value}>{children}</ExtrasContext.Provider>;
}

export const useExtras = () => useContext(ExtrasContext);

/** "Dissolved oxygen, mg/L" under a Telugu label; just the unit in English. */
export function useSubLabel() {
  const { englishMetricNames } = useExtras();
  return (metric: Metric, localName: string, unit: string) => {
    const english = englishMetricNames?.[metric];
    return english && english !== localName ? `${english}, ${unit}` : unit;
  };
}
