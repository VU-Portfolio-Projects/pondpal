"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import type { ComponentProps, MouseEvent } from "react";

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  /** Path without the language prefix: "/ponds/pond-3". */
  href: string;
};

/**
 * A normal link while online. With no signal it does a plain browser
 * navigation instead, which the service worker answers from the page cache at
 * once. Without this, the router would first try to fetch from the server and
 * only fall back after the request fails.
 */
export function OfflineLink({ href, onClick, ...rest }: Props) {
  const locale = useLocale();
  const target = `/${locale}${href === "/" ? "" : href}`;

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (!navigator.onLine) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(target);
    }
  }

  return <Link {...rest} href={target} onClick={handleClick} prefetch={false} />;
}
