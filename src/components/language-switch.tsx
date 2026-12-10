"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { routing } from "@/i18n/routing";
import { useExtras } from "./extras";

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
        >
          {languageNames[l] ?? l}
        </Link>
      ))}
    </>
  );
}

/** Telugu or English, per user. The choice is the URL, so it survives a reload. */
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
