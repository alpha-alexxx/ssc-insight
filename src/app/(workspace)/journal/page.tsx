import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { requireUser } from "@/lib/auth/require-user";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto } from "@/lib/rsc/prefetch";
import { istDateKey } from "@/lib/format";
import {
  loadCollections,
  loadJournalDay,
  loadJournalSummary,
  listCapsules,
} from "@/lib/journal/service";
import { journalKeys } from "@/lib/queries/journal";
import { JournalRouteV2 } from "./_journal/new/journal-route-v2";
import { readJournalLocation } from "./_journal/new/location";
export const dynamic = "force-dynamic";

/** Route metadata: composes with the root layout template. */
export const metadata = { title: "Journal" };
export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser(),
    params = await searchParams,
    today = istDateKey(new Date());
  const search = new URLSearchParams();
  for (const key of ["date", "collection", "view"]) {
    const value = params[key];
    if (typeof value === "string") search.set(key, value);
  }
  const { date, collectionId, view } = readJournalLocation(search.toString(), today);
  const client = getQueryClient();
  await prefetchInto(client, [
    {
      key: journalKeys.day(date, collectionId),
      load: () => loadJournalDay(user.id, date, collectionId),
    },
    { key: journalKeys.collections, load: () => loadCollections(user.id) },
    { key: journalKeys.capsules, load: () => listCapsules(user.id) },
    { key: journalKeys.summary(30), load: () => loadJournalSummary(user.id, 30, today) },
    { key: journalKeys.summary(90), load: () => loadJournalSummary(user.id, 90, today) },
  ]);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <JournalRouteV2
        initialDate={date}
        initialCollectionId={collectionId}
        initialView={view}
        today={today}
      />
    </HydrationBoundary>
  );
}
