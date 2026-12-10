import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { routing } from "./routing";
import { formats } from "./formats";

export default getRequestConfig(async ({ locale: explicit }) => {
  // Server Actions and Route Handlers pass the locale explicitly; pages and
  // layouts read it from the root `[locale]` segment.
  const candidate = explicit ?? (await rootLocale());
  const locale = hasLocale(routing.locales, candidate)
    ? candidate
    : routing.defaultLocale;

  return {
    locale,
    timeZone: "Asia/Kolkata",
    formats,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
