"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { routing } from "@/i18n/routing";
import { useExtras } from "./extras";
import { LOCALE_COOKIE } from "./locale-memory";

function Links({ variant }: { variant: "buttons" | "segment" }) {
  const locale = useLocale();
  const pathname = usePathname();
  const { languageNames } = useExtras();
  const rest = pathname.replace(/^\/(te|en)(?=\/|$)/, "");
  return (
    <>
      {routing.locales.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}`}
          lang={l}
          hrefLang={l}
          prefetch={false}
          aria-current={l === locale ? "true" : undefined}
          className={variant === "segment" ? "seg-btn grid place-items-center no-underline" : "btn btn-small"}
          style={l === locale ? { background: "var(--ink)", color: "var(--bg)" } : undefined}
          data-testid={`lang-${l}`}
          onClick={() => {
            document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
          }}
        >
          {languageNames[l] ?? l}
        </Link>
      ))}
    </>
  );
}

/**
 * English or Telugu, per visitor. The choice is the URL, so it survives a
 * reload, and a cookie, so "/" opens in it next time.
 */
export function LanguageSwitch({ variant = "buttons" }: { variant?: "buttons" | "segment" }) {
  const t = useTranslations("menu");
  return (
    <nav aria-label={t("language")} className={variant === "segment" ? "seg" : "flex gap-2"} style={{ minHeight: 48 }}>
      <Suspense fallback={null}>
        <Links variant={variant} />
      </Suspense>
    </nav>
  );
}
