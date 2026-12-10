"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Metric } from "@/lib/domain/metrics";

export interface Extras {
  /** Each language's name written in that language, for the switcher. */
  languageNames: Record<string, string>;
}

const ExtrasContext = createContext<Extras>({ languageNames: {} });

export function ExtrasProvider({ value, children }: { value: Extras; children: ReactNode }) {
  return <ExtrasContext.Provider value={value}>{children}</ExtrasContext.Provider>;
}

export const useExtras = () => useContext(ExtrasContext);

/**
 * The line under a metric's name: just its unit. Each language shows only
 * itself, so a Telugu label no longer carries the English name underneath.
 */
export function useSubLabel() {
  return (_metric: Metric, _localName: string, unit: string) => unit;
}
