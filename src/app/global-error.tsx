"use client";

import en from "../../messages/en.json";
import te from "../../messages/te.json";

/**
 * Last resort: the root layout itself failed, so there is no language context.
 * Both languages are shown, Telugu first.
 */
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="te">
      <body style={{ margin: 0, padding: 24, fontFamily: "system-ui, sans-serif", background: "#ffffff", color: "#06181b" }}>
        <main style={{ maxWidth: 560, margin: "0 auto", display: "grid", gap: 16 }}>
          <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>{te.errorPage.title}</h1>
          <p style={{ margin: 0, fontWeight: 600 }}>{te.errorPage.safe}</p>
          <h2 lang="en" style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{en.errorPage.title}</h2>
          <p lang="en" style={{ margin: 0, fontWeight: 600 }}>{en.errorPage.safe}</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ minHeight: 56, borderRadius: 14, border: "2px solid #0a6b74", background: "#0a6b74", color: "#ffffff", fontWeight: 800, fontSize: 18, cursor: "pointer" }}
          >
            {te.errorPage.retry} / {en.errorPage.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
