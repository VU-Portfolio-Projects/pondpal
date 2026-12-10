import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { BrandMark } from "@/components/brand-mark";
import { OfflineLink } from "@/components/offline-link";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("offlinePage");
  return { title: t("title") };
}

/** Shown by the service worker when a page was never saved on this phone. */
export default function OfflinePage() {
  const t = useTranslations("offlinePage");
  return (
    <>
      <header className="bar">
        <div className="wrap bar-in">
          <span className="brand">
            <BrandMark />
            <span>{t("brand")}</span>
          </span>
        </div>
      </header>
      <main id="main" className="wrap wrap-narrow py-8 flex flex-col gap-4">
        <h1 className="text-[30px]">{t("title")}</h1>
        <p className="m-0 font-semibold soft">{t("body")}</p>
        <p className="notice notice-ok m-0">{t("safe")}</p>
        <OfflineLink href="/ponds" className="btn btn-primary self-start">
          {t("openPonds")}
        </OfflineLink>
      </main>
    </>
  );
}
