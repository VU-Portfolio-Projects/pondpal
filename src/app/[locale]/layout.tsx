import "../globals.css";
import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Noto_Sans_Telugu } from "next/font/google";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ExtrasProvider } from "@/components/extras";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { formats } from "@/i18n/formats";
import { routing } from "@/i18n/routing";
import { FARM_TIME_ZONE } from "@/lib/domain/time";
import en from "../../../messages/en.json";
import te from "../../../messages/te.json";

// Atkinson Hyperlegible was drawn for low vision: letters and digits that stay
// apart in glare (1 l I, 0 O, 3 8). Noto Sans Telugu carries the Telugu text.
const latin = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
});
const telugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  variable: "--font-telugu",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    title: { default: t("title"), template: `%s · ${t("appName")}` },
    description: t("description"),
    applicationName: "PondPal",
    appleWebApp: { capable: true, title: "PondPal", statusBarStyle: "default" },
    icons: {
      icon: [
        { url: "/icons/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0a6b74" },
    { media: "(prefers-color-scheme: dark)", color: "#05181b" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await rootLocale();
  if (!hasLocale(routing.locales, locale)) notFound();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${latin.variable} ${telugu.variable}`}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages} formats={formats} timeZone={FARM_TIME_ZONE}>
          <ExtrasProvider
            value={{
              languageNames: { te: te.language.self, en: en.language.self },
              englishMetricNames:
                locale === "te"
                  ? {
                      do: en.metrics.do.name,
                      ph: en.metrics.ph.name,
                      salinity: en.metrics.salinity.name,
                      temp: en.metrics.temp.name,
                      ammonia: en.metrics.ammonia.name,
                    }
                  : null,
            }}
          >
            <ServiceWorkerRegister />
            {children}
          </ExtrasProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
