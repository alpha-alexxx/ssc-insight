import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { requireUser } from "@/features/auth/require-user";
import { getQueryClient } from "@/platform/query-client";
import { prefetchInto } from "@/platform/rsc/prefetch";
import { istDateKey } from "@/platform/format";
import {
  loadCollections,
  loadJournalDay,
  loadJournalOverview,
  loadJournalActivity,
  loadJournalList,
  loadJournalTrends,
  listCapsules,
} from "@/features/journal/service";
import { journalKeys } from "@/features/journal/queries";
import { NotebookStudio } from "./_journal/journal-workspace";
import { JOURNAL_PROMPTS } from "@/features/journal/prompts";
import { emptyJournalFilters } from "@/features/journal/core";
import { shiftMonth } from "@/features/journal/dates";
import "./_journal/journal-workspace.css";
import { readJournalLocation } from "@/features/journal/location";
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
  const initial = readJournalLocation(search.toString(), today);
  const { date, collectionId, view } = initial;
  const client = getQueryClient();
  const month = shiftMonth(date, 0);
  const entries: Parameters<typeof prefetchInto>[1] = [
    { key: journalKeys.collections, load: () => loadCollections(user.id) },
  ];
  if (view === "overview" || view === "insights")
    entries.push({
      key: journalKeys.activity(month, date),
      load: () => loadJournalActivity(user.id, month, date),
    });
  switch (view) {
    case "overview":
      entries.push(
        {
          key: journalKeys.overview(date, collectionId),
          load: () => loadJournalOverview(user.id, date, collectionId),
        },
        {
          key: journalKeys.prompts(0),
          load: async () => [
            {
              text: JOURNAL_PROMPTS[0].question,
              intentId: JOURNAL_PROMPTS[0].id,
              source: "library",
            },
          ],
        },
      );
      break;
    case "today":
      entries.push({
        key: journalKeys.day(date, collectionId),
        load: () => loadJournalDay(user.id, date, collectionId, "writer"),
      });
      break;
    case "timeline":
      entries.push({
        key: journalKeys.list(emptyJournalFilters),
        load: async () => ({ pages: [await loadJournalList(user.id)], pageParams: [""] }),
      });
      break;
    case "insights":
      entries.push({
        key: journalKeys.trends(30, today),
        load: () => loadJournalTrends(user.id, 30, today),
      });
      break;
    case "letters":
      entries.push({ key: journalKeys.capsules, load: () => listCapsules(user.id) });
      break;
  }
  await prefetchInto(client, entries);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <NotebookStudio initial={initial} today={today} />
    </HydrationBoundary>
  );
}
