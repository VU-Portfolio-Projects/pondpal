import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import en from "../../messages/en.json";
import te from "../../messages/te.json";

export const metadata: Metadata = { title: "404 · PondPal" };

/** A URL that matches no route at all (no language prefix). English. */
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif" }}>
        <main className="wrap wrap-narrow py-8 flex flex-col gap-4">
          <p className="m-0 tag tag-mud self-start num">404</p>
          <h1 className="text-[30px]">{en.notFound.title}</h1>
          <p className="m-0 font-semibold soft">{en.notFound.body}</p>
          <div className="flex gap-3 flex-wrap">
            <Link className="btn btn-primary" href="/en">
              {en.notFound.home}
            </Link>
            {/* The language's own name, as in every language switcher. */}
            <Link className="btn" href="/te" lang="te" hrefLang="te">
              {te.language.self}
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
