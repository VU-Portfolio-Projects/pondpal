"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { restartDemo, signOut } from "@/app/actions";
import { wipeLocal } from "@/lib/offline/db";
import { useLocalSession, useOnline, useWaitingCount } from "@/lib/offline/hooks";
import { clearPageCache, syncNow } from "@/lib/offline/sync-client";
import { BrandMark } from "./brand-mark";
import { LanguageSwitch } from "./language-switch";
import { OfflineLink } from "./offline-link";
import { SyncChip } from "./sync-chip";
import { SyncProvider } from "./sync-provider";

/** The bar on every farm screen: where you are, the sync chip, the menu. */
export function AppBar() {
  const t = useTranslations("menu");
  const tSync = useTranslations("sync");
  const locale = useLocale();
  const session = useLocalSession();
  const waiting = useWaitingCount() ?? 0;
  const online = useOnline();
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  /**
   * Anchors the panel to the menu button: its right edge on the button's right
   * edge and its top just under the app bar. CSS decides between the dropdown
   * (wide screens) and the full-width sheet (phones) from these two numbers.
   */
  const place = useCallback(() => {
    const panel = dialog.current;
    const btn = button.current;
    const header = bar.current;
    if (!panel || !btn || !header) return;
    const viewport = document.documentElement.clientWidth;
    panel.style.setProperty("--menu-top", `${Math.round(header.getBoundingClientRect().bottom)}px`);
    panel.style.setProperty("--menu-right", `${Math.max(0, Math.round(viewport - btn.getBoundingClientRect().right))}px`);
  }, []);

  function openMenu() {
    setConfirming(false);
    place();
    dialog.current?.showModal();
    setOpen(true);
  }

  function closeMenu() {
    dialog.current?.close();
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, place]);

  // Next.js keeps a route mounted but hidden after a soft navigation; a modal
  // left open there would make the next page inert. Close it when this bar's
  // effects are torn down.
  useEffect(() => {
    const panel = dialog.current;
    return () => {
      if (panel?.open) panel.close();
    };
  }, []);

  /** A click on the backdrop (outside the panel's box) or on a link closes it. */
  function onPanelClick(event: MouseEvent<HTMLDialogElement>) {
    const panel = dialog.current;
    if (!panel) return;
    if ((event.target as Element).closest("a[href]")) {
      closeMenu();
      return;
    }
    if (event.target !== panel) return;
    const r = panel.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    // Keyboard "clicks" report 0,0; only real pointer clicks outside close it.
    if (!inside && (event.clientX !== 0 || event.clientY !== 0)) closeMenu();
  }

  async function startOver() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await restartDemo();
      if (!result.ok) throw new Error("reset failed");
      await syncNow();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/${locale}/ponds`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  async function reallySignOut() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await signOut();
      if (!result.ok) throw new Error("sign out failed");
      await wipeLocal();
      await clearPageCache();
      // A full page load on purpose: nothing from the signed-in session may
      // survive in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/${locale}`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  function askSignOut() {
    if (waiting > 0) setConfirming(true);
    else void reallySignOut();
  }

  return (
    <header className="bar" ref={bar}>
      <a className="skip" href="#main">
        {t("skip")}
      </a>
      <SyncProvider active />
      <div className="wrap bar-in">
        <OfflineLink href="/ponds" className="brand" aria-label={t("home")}>
          <BrandMark />
          <span>{t("brand")}</span>
        </OfflineLink>
        <div className="bar-spacer" />
        <SyncChip />
        <button
          type="button"
          ref={button}
          className="icon-btn"
          aria-label={t("open")}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls="app-menu"
          data-testid="menu-button"
          onClick={() => (open ? closeMenu() : openMenu())}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <dialog
        ref={dialog}
        id="app-menu"
        className="menu-panel"
        aria-labelledby="menu-title"
        data-testid="menu-panel"
        onClick={onPanelClick}
        onClose={() => {
          setOpen(false);
          button.current?.focus();
        }}
      >
        {confirming ? (
          <div className="flex flex-col gap-4" data-testid="signout-warning">
            <h2 id="menu-title" className="text-[22px]">
              {t("unsentTitle", { count: waiting })}
            </h2>
            <p className="m-0 font-semibold">{t("unsentBody", { count: waiting })}</p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!online}
              onClick={async () => {
                const result = await syncNow();
                if (result.ok) setConfirming(false);
              }}
            >
              <span>
                {t("syncFirst")}
                {!online ? <span className="btn-sub">{tSync("noSignal")}</span> : null}
              </span>
            </button>
            <button type="button" className="btn btn-block" onClick={closeMenu}>
              {t("staySignedIn")}
            </button>
            <button type="button" className="btn btn-danger btn-block" disabled={busy || !online} onClick={() => void reallySignOut()}>
              {t("signOutAnyway", { count: waiting })}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="menu-title" className="text-[22px]">
                  {session?.me?.name ?? t("brand")}
                </h2>
                {session?.me ? (
                  <p className="m-0 soft font-bold">
                    {t(`role.${session.me.role}`)} · {session.me.farmName}
                  </p>
                ) : null}
              </div>
              <button type="button" className="icon-btn" style={{ borderColor: "var(--line)" }} aria-label={t("close")} onClick={closeMenu}>
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div>
              <p className="m-0 mb-2 font-extrabold">{t("language")}</p>
              <LanguageSwitch variant="segment" />
            </div>

            {waiting > 0 ? (
              <p className="notice m-0" role="status">
                {tSync("waitingLong", { count: waiting })}
              </p>
            ) : null}

            {session?.me?.farmId === "demo-farm" ? (
              <button type="button" className="btn btn-mud btn-block" data-testid="restart-demo" disabled={busy || !online} onClick={() => void startOver()}>
                <span>
                  {t("restartDemo")}
                  <span className="btn-sub">{online ? t("restartDemoSub") : t("signOutNeedsSignal")}</span>
                </span>
              </button>
            ) : null}

            <button type="button" className="btn btn-block" data-testid="signout" disabled={busy || !online} onClick={askSignOut}>
              <span>
                {busy ? t("signingOut") : t("signOut")}
                {!online ? <span className="btn-sub">{t("signOutNeedsSignal")}</span> : null}
              </span>
            </button>
            {failed ? (
              <p className="alert m-0" role="alert">
                {t("signOutFailed")}
              </p>
            ) : null}
          </div>
        )}
      </dialog>
    </header>
  );
}
