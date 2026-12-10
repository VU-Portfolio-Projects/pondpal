import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import en from "../../messages/en.json";
import te from "../../messages/te.json";

export const metadata: Metadata = { title: "404 · PondPal" };

/** A URL that matches no route at all (no language prefix). Telugu first. */
export default function GlobalNotFound() {
  return (
    <html lang="te">
      <body style={{ fontFamily: "system-ui, sans-serif" }}>
        <main className="wrap wrap-narrow py-8 flex flex-col gap-4">
          <p className="m-0 tag tag-mud self-start num">404</p>
          <h1 className="text-[30px]">{te.notFound.title}</h1>
          <p className="m-0 font-semibold soft">{te.notFound.body}</p>
          <Link className="btn btn-primary self-start" href="/te">
            {te.notFound.home}
          </Link>
          <h2 lang="en" className="text-[24px] mt-4">
            {en.notFound.title}
          </h2>
          <p lang="en" className="m-0 font-semibold soft">
            {en.notFound.body}
          </p>
          <Link lang="en" className="btn self-start" href="/en">
            {en.notFound.home}
          </Link>
        </main>
      </body>
    </html>
  );
}
