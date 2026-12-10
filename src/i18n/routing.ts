import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["te", "en"],
  defaultLocale: "te",
  localePrefix: "always",
});

export type AppLocale = (typeof routing.locales)[number];
