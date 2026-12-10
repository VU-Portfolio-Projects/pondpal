import type { Formats } from "next-intl";

/** Shared number and date formats. In Telugu, `te` resolves to te-IN: Telugu month and
 * day names, Indian digit grouping (1,24,000), everyday Latin digits. */
export const formats = {
  dateTime: {
    day: { day: "numeric", month: "short" },
    dayLong: { weekday: "short", day: "numeric", month: "long" },
    time: { hour: "numeric", minute: "2-digit" },
    stamp: { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" },
  },
  number: {
    whole: { maximumFractionDigits: 0 },
    one: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    two: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  },
} satisfies Formats;
