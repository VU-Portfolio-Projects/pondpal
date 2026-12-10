"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useFormStatus } from "react-dom";
import { demoSignIn } from "@/app/actions";
import { useLocalSession, useOnline, useWaitingCount } from "@/lib/offline/hooks";
import { OfflineLink } from "./offline-link";

function RoleButton({ role, primary }: { role: "technician" | "owner"; primary?: boolean }) {
  const t = useTranslations("landing");
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("role") === role;
  const online = useOnline();
  return (
    <button
      type="submit"
      name="role"
      value={role}
      className={`btn btn-block ${primary ? "btn-primary" : ""}`}
      disabled={pending || !online}
      data-testid={`demo-${role}`}
    >
      <span>
        {mine ? t("opening") : t(`as.${role}`)}
        <span className="btn-sub">{t(`asSub.${role}`)}</span>
      </span>
    </button>
  );
}

function SignInHint() {
  const t = useTranslations("landing");
  const params = useSearchParams();
  if (params.get("signin") !== "1") return null;
  return (
    <p className="notice m-0" role="status">
      {t("signInFirst")}
    </p>
  );
}

/** The demo door: two buttons, no signup, no password. */
export function DemoEntry() {
  const t = useTranslations("landing");
  const locale = useLocale();
  const online = useOnline();
  const session = useLocalSession();
  const waiting = useWaitingCount() ?? 0;

  return (
    <div className="card flex flex-col gap-3" style={{ borderWidth: 3 }}>
      <h2 className="text-[24px]">{t("tryDemo")}</h2>
      <p className="m-0 soft font-semibold">{t("tryDemoBody")}</p>
      <Suspense fallback={null}>
        <SignInHint />
      </Suspense>
      {!online ? (
        <p className="notice m-0" role="status">
          {t("offline")}
        </p>
      ) : null}
      {waiting > 0 ? (
        <p className="notice m-0" role="status">
          {t("unsent", { count: waiting })}
        </p>
      ) : null}
      <form action={demoSignIn} className="flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        <RoleButton role="technician" primary />
        <RoleButton role="owner" />
      </form>
      {session?.me && !session.signedOut ? (
        <OfflineLink href="/ponds" className="btn btn-mud btn-block">
          {t("continueAs", { name: session.me.name })}
        </OfflineLink>
      ) : null}
    </div>
  );
}
