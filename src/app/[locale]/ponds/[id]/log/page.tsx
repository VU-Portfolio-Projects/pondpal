import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { LogScreen } from "@/components/log-screen";
import { ScreenSkeleton } from "@/components/pond-gate";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("log");
  return { title: t("metaTitle") };
}

/** The entry form. Saving writes to IndexedDB and never waits on the network. */
export default function LogPage({ params }: PageProps<"/[locale]/ponds/[id]/log">) {
  return (
    <>
      <AppBar />
      <main id="main" className="wrap wrap-narrow py-5">
        <Suspense fallback={<ScreenSkeleton />}>
          <LogScreen params={params} />
        </Suspense>
      </main>
    </>
  );
}
