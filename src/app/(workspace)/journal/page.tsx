import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { requireUser } from "@/lib/auth/require-user";
import { getQueryClient } from "@/lib/query-client";
import { prefetchInto } from "@/lib/rsc/prefetch";
import { istDateKey, isIsoDate } from "@/lib/format";
import { loadJournalDay, loadJournalSummary } from "@/lib/journal/service";
import { journalKeys } from "@/lib/queries/journal";
import { JournalRoute } from "./_journal/journal-route";
export const dynamic = "force-dynamic";
export default async function JournalPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(), params = await searchParams, today = istDateKey(new Date());
  const raw = typeof params.date === "string" ? params.date : today;
  const date = isIsoDate(raw) && raw <= today ? raw : today;
  const client = getQueryClient();
  await prefetchInto(client, [
    { key: journalKeys.day(date), load: () => loadJournalDay(user.id, date) },
    { key: journalKeys.summary(30), load: () => loadJournalSummary(user.id, 30) },
  ]);
  return <HydrationBoundary state={dehydrate(client)}><JournalRoute initialDate={date} today={today} /></HydrationBoundary>;
}
