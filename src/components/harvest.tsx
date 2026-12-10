"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { markHarvested } from "@/app/actions";
import { useOnline } from "@/lib/offline/hooks";
import { syncNow } from "@/lib/offline/sync-client";

/** Closing a crop: the pond is archived, and every reading stays readable. */
export function Harvest({ pondId, pondName }: { pondId: string; pondName: string }) {
  const t = useTranslations("harvest");
  const online = useOnline();
  const dialog = useRef<HTMLDialogElement>(null);
  const [kg, setKg] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "invalid" | "failed">("idle");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const harvestKg = Number(kg.replace(",", "."));
    if (!Number.isFinite(harvestKg) || harvestKg < 1) {
      setStatus("invalid");
      return;
    }
    setStatus("saving");
    try {
      const result = await markHarvested({ pondId, harvestKg });
      if (!result.ok) {
        setStatus(result.error === "invalid" ? "invalid" : "failed");
        return;
      }
      await syncNow();
      dialog.current?.close();
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="harvest-title">
      <h2 id="harvest-title" className="text-[22px]">
        {t("title")}
      </h2>
      <p className="m-0 soft font-semibold">{t("body")}</p>
      <button type="button" className="btn btn-mud btn-small self-start" disabled={!online} data-testid="harvest-open" onClick={() => dialog.current?.showModal()}>
        <span>
          {t("open")}
          {!online ? <span className="btn-sub">{t("needsSignal")}</span> : null}
        </span>
      </button>
      <dialog ref={dialog} className="sheet" aria-labelledby="harvest-dialog-title">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h2 id="harvest-dialog-title" className="text-[22px]">
            {t("dialogTitle", { pond: pondName })}
          </h2>
          <p className="m-0 font-semibold">{t("dialogBody")}</p>
          <label className="flex flex-col gap-1 font-bold">
            {t("kgLabel")}
            <input className="input num" inputMode="decimal" required value={kg} data-testid="harvest-kg" onChange={(e) => { setKg(e.currentTarget.value); setStatus("idle"); }} />
          </label>
          {status === "invalid" ? <p className="alert m-0" role="alert">{t("invalid")}</p> : null}
          {status === "failed" ? <p className="alert m-0" role="alert">{t("failed")}</p> : null}
          <button type="submit" className="btn btn-primary btn-block" disabled={status === "saving"} data-testid="harvest-confirm">
            {status === "saving" ? t("saving") : t("confirm")}
          </button>
          <button type="button" className="btn btn-block" onClick={() => dialog.current?.close()}>
            {t("cancel")}
          </button>
        </form>
      </dialog>
    </section>
  );
}
