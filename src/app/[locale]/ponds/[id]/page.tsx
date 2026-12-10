import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { ScreenSkeleton } from "@/components/pond-gate";
import { PondScreen } from "@/components/pond-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pond");
  return { title: t("metaTitle") };
}

/**
 * The server sends only the frame. Trends, alerts and history are drawn on the
 * phone from IndexedDB, so this page is identical online and in airplane mode,
 * and a reading saved a second ago is already on the chart.
 */
export default function PondPage({ params }: PageProps<"/[locale]/ponds/[id]">) {
  return (
    <>
      <AppBar />
      <main id="main" className="wrap wrap-narrow py-5">
        <Suspense fallback={<ScreenSkeleton />}>
          <PondScreen params={params} />
        </Suspense>
      </main>
    </>
  );
}
