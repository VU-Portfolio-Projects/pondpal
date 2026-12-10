import { useTranslations } from "next-intl";
import { BrandMark } from "@/components/brand-mark";
import { DemoEntry } from "@/components/demo-entry";
import { LanguageSwitch } from "@/components/language-switch";

function PreviewRow({ name, sub, value, bad }: { name: string; sub: string; value: string; bad?: boolean }) {
  return (
    <div className="field" data-state={bad ? "low" : "ok"}>
      <div>
        <div className="field-name">{name}</div>
        <span className="label-sub">{sub}</span>
      </div>
      <div className="stepper">
        <span className="step-btn" style={{ width: 44, height: 44 }}>
          <svg width="18" height="18" viewBox="0 0 20 20"><path d="M4 10h12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
        </span>
        <span className="step-value num grid place-items-center" style={{ height: 44, width: "3.4em" }}>{value}</span>
        <span className="step-btn" style={{ width: 44, height: 44 }}>
          <svg width="18" height="18" viewBox="0 0 20 20"><path d="M4 10h12M10 4v12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
        </span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const t = useTranslations("landing");
  const tm = useTranslations("metrics");
  const steps = ["one", "two", "three", "four", "five"] as const;
  const points = ["offline", "fast", "trend"] as const;

  return (
    <>
      <header className="bar">
        <div className="wrap bar-in">
          <span className="brand">
            <BrandMark />
            <span>{t("brand")}</span>
          </span>
          <div className="bar-spacer" />
        </div>
      </header>
      <main id="main" className="wrap py-6 flex flex-col gap-10">
        <div className="flex justify-end">
          <LanguageSwitch />
        </div>

        <section className="grid gap-8 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start">
          <div className="flex flex-col gap-5">
            <p className="m-0 tag tag-mud self-start">{t("kicker")}</p>
            <h1 className="text-[clamp(32px,7vw,54px)]">{t("title")}</h1>
            <p className="m-0 text-[19px] font-semibold soft max-w-[52ch]">{t("lead")}</p>
            <DemoEntry />
          </div>

          <div className="card" aria-hidden="true" style={{ borderLeftWidth: 10, borderLeftColor: "var(--mud)" }}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <b className="text-[18px]">{t("preview.pond")}</b>
              <span className="chip chip-waiting" style={{ cursor: "default" }}>{t("preview.chip")}</span>
            </div>
            <PreviewRow name={tm("do.name")} sub={tm("do.unit")} value="3.9" bad />
            <PreviewRow name={tm("ph.name")} sub={tm("ph.unit")} value="7.9" />
            <PreviewRow name={tm("salinity.name")} sub={tm("salinity.unit")} value="12" />
            <div className="btn btn-primary btn-block mt-2">{t("preview.save")}</div>
          </div>
        </section>

        <section aria-labelledby="why" className="flex flex-col gap-4">
          <h2 id="why" className="text-[26px]">{t("whyTitle")}</h2>
          <ul className="grid gap-4 md:grid-cols-3 list-none p-0 m-0">
            {points.map((p) => (
              <li key={p} className="card">
                <h3 className="text-[19px] mb-1">{t(`points.${p}.title`)}</h3>
                <p className="m-0 soft font-semibold">{t(`points.${p}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="demo" className="card" style={{ background: "var(--tint)" }}>
          <h2 id="demo" className="text-[24px] mb-3">{t("demoTitle")}</h2>
          <ol className="m-0 pl-7 flex flex-col gap-2 font-semibold list-decimal">
            {steps.map((s) => (
              <li key={s}>{t(`steps.${s}`)}</li>
            ))}
          </ol>
        </section>

        <footer className="soft font-semibold text-[15px] pb-8">
          <p className="m-0">{t("sample")}</p>
        </footer>
      </main>
    </>
  );
}
