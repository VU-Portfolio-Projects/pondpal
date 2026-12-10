import { useTranslations } from "next-intl";
import { BrandMark } from "@/components/brand-mark";
import { OfflineLink } from "@/components/offline-link";

export default function NotFound() {
  const t = useTranslations("notFound");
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
        <p className="m-0 tag tag-mud self-start num">404</p>
        <h1 className="text-[30px]">{t("title")}</h1>
        <p className="m-0 font-semibold soft">{t("body")}</p>
        <div className="flex gap-3 flex-wrap">
          <OfflineLink href="/ponds" className="btn btn-primary">
            {t("ponds")}
          </OfflineLink>
          <OfflineLink href="/" className="btn">
            {t("home")}
          </OfflineLink>
        </div>
      </main>
    </>
  );
}
