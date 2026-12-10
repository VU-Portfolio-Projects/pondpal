"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { addPond } from "@/app/actions";
import { farmDay } from "@/lib/domain/time";
import { useOnline } from "@/lib/offline/hooks";
import { syncNow } from "@/lib/offline/sync-client";
import { PlusIcon } from "./icons";

export function AddPond() {
  const t = useTranslations("addPond");
  const router = useRouter();
  const online = useOnline();
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "invalid" | "failed">("idle");
  const [today, setToday] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("saving");
    try {
      const result = await addPond({
        name: String(data.get("name") ?? ""),
        areaAcres: String(data.get("areaAcres") ?? ""),
        stockedOn: String(data.get("stockedOn") ?? ""),
        seedCount: String(data.get("seedCount") ?? ""),
      });
      if (!result.ok) {
        setStatus(result.error === "invalid" ? "invalid" : "failed");
        return;
      }
      await syncNow();
      form.reset();
      dialog.current?.close();
      setStatus("idle");
      router.refresh();
    } catch {
      setStatus("failed");
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-small self-start"
        disabled={!online}
        data-testid="add-pond"
        onClick={() => {
          setToday(farmDay(new Date()));
          dialog.current?.showModal();
        }}
      >
        <PlusIcon size={18} />
        <span>
          {t("open")}
          {!online ? <span className="btn-sub">{t("needsSignal")}</span> : null}
        </span>
      </button>
      <dialog ref={dialog} className="sheet" aria-labelledby="add-pond-title">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h2 id="add-pond-title" className="text-[22px]">
            {t("title")}
          </h2>
          <label className="flex flex-col gap-1 font-bold">
            {t("name")}
            <input className="input" name="name" maxLength={40} placeholder={t("namePlaceholder")} />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            {t("area")}
            <input className="input num" name="areaAcres" inputMode="decimal" required />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            {t("stockedOn")}
            <input className="input num" name="stockedOn" type="date" required max={today} defaultValue={today} key={today} />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            {t("seedCount")}
            <input className="input num" name="seedCount" inputMode="numeric" required />
          </label>
          <p className="m-0 soft font-semibold text-[15px]">{t("limitsNote")}</p>
          {status === "invalid" ? <p className="alert m-0" role="alert">{t("invalid")}</p> : null}
          {status === "failed" ? <p className="alert m-0" role="alert">{t("failed")}</p> : null}
          <button type="submit" className="btn btn-primary btn-block" disabled={status === "saving"}>
            {status === "saving" ? t("saving") : t("save")}
          </button>
          <button type="button" className="btn btn-block" onClick={() => dialog.current?.close()}>
            {t("cancel")}
          </button>
        </form>
      </dialog>
    </>
  );
}
