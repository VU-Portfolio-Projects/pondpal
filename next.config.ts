import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import createNextIntlPlugin from "next-intl/plugin";

// The service worker is only built by `next build --webpack`; this silences
// the reminder Serwist prints when other Next commands run on Turbopack.
process.env.SERWIST_SUPPRESS_TURBOPACK_WARNING = "1";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// The service worker is compiled by Serwist's webpack plugin, so it only
// exists in production builds (`next build --webpack`). `next dev` runs on
// Turbopack without a service worker.
const withSerwist = withSerwistInit({
  swSrc: "src/sw/index.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  register: false,
  reloadOnOnline: false,
  cacheOnNavigation: false,
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A real 404 page for URLs that match no route (the root layout lives
    // under [locale], so there is no layout to fall back on).
    globalNotFound: true,
  },
  // No proxy.ts on purpose: the Netlify adapter could not package a Node
  // proxy from the webpack build on Windows. The one redirect the app needs is
  // static, and the session is checked where the data is read.
  async redirects() {
    return [{ source: "/", destination: "/te", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default withSerwist(withNextIntl(nextConfig));
