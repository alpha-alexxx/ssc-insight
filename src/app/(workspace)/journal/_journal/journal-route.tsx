"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/skeleton";
import { isIsoDate, istDateKey } from "@/lib/format";
import { journalDayOptions, journalSummaryOptions, journalKeys } from "@/lib/queries/journal";
import { JournalEditor } from "./journal-editor";
import { JournalInsights } from "./journal-insights";
import { JournalRail } from "./journal-rail";
import styles from "./journal.module.css";

type View = "write" | "insights";
export function JournalRoute({ initialDate, today: serverToday }: { initialDate: string; today: string }) {
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>("write");
  const [today, setToday] = useState(serverToday), [date, setDate] = useState(initialDate), [range, setRange] = useState(30);
  const [guard, setGuard] = useState<(() => boolean) | null>(null);
  const day = useQuery(journalDayOptions(date)), summary = useQuery(journalSummaryOptions(range));
  const client = useQueryClient();
  const updateGuard = useCallback((value: (() => boolean) | null) => setGuard(() => value), []);
  useEffect(() => { const timer = setInterval(() => setToday(istDateKey(new Date())), 30_000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    const pop = () => {
      const target = new URLSearchParams(location.search).get("date") ?? istDateKey(new Date());
      if (guard && !guard()) { history.pushState(null, "", "/journal?date=" + date); return; }
      setDate(isIsoDate(target) && target <= istDateKey(new Date()) ? target : istDateKey(new Date()));
      setView("write");
    };
    window.addEventListener("popstate", pop); return () => window.removeEventListener("popstate", pop);
  }, [date, guard]);
  const navigate = (next: string) => {
    if (!isIsoDate(next) || next > today || (next !== date && guard && !guard())) return;
    if (next !== date) { setDate(next); history.pushState(null, "", "/journal?date=" + next); }
    if (view !== "write") {
      setView("write");
      requestAnimationFrame(() => tabs.current?.querySelector<HTMLButtonElement>('[data-view="write"]')?.focus());
    }
  };
  const refreshed = useCallback(() => { void client.invalidateQueries({ queryKey: journalKeys.all }); }, [client]);
  return <div className={styles.workspace}>
    <header className={styles.pageHeader}>
      <div><h1>Journal</h1><p>A moment for yourself.</p></div>
      <details className={styles.privacy}><summary><Icon name="lock" size={14}/><span>Private &amp; encrypted</span><Icon name="chevronDown" size={14}/></summary>
        <div className={styles.privacyContent}><p>Your writing, answers, mood, rating and letters are never sent to AI. Only a generic daily-question intent is sent.</p><p>Stored content is account-encrypted. The application server can decrypt it after sign-in; this is not end-to-end encryption.</p></div>
      </details>
    </header>
    <div ref={tabs} className={styles.tabs} role="tablist" aria-label="Journal views">
      {(["write", "insights"] as const).map(item => <button key={item} type="button" role="tab" data-view={item} id={id + "-" + item + "-tab"} aria-selected={view === item} aria-controls={id + "-" + item} tabIndex={view === item ? 0 : -1}
        onClick={() => setView(item)} onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? "write" : event.key === "End" ? "insights" : item === "write" ? "insights" : "write";
          setView(next); tabs.current?.querySelector<HTMLButtonElement>('[data-view="' + next + '"]')?.focus();
        }}>{item === "write" ? "Write" : "Insights"}</button>)}
    </div>
    <div id={id + "-write"} role="tabpanel" aria-labelledby={id + "-write-tab"} hidden={view !== "write"} tabIndex={0}>
      <div className={styles.writingLayout}>
        <div className="min-w-0">
          {day.isPending ? <div className={styles.dayLoading} aria-label="Opening journal"><Skeleton height={54}/><Skeleton height={440}/><Skeleton height={120}/></div>
            : day.isError && !day.data ? <div role="alert" className={styles.readError}><h2>Your journal could not be opened</h2><p>{day.error instanceof Error ? day.error.message : "Please retry."}</p><Button className="mt-4" onClick={() => void day.refetch()}>Retry</Button></div>
            : day.data && <JournalEditor key={date} day={day.data} today={today} onSaved={refreshed} onGuardChange={updateGuard} onNavigate={navigate}/>}
        </div>
        <JournalRail date={date} today={today} summary={summary.data} error={summary.isError} onNavigate={navigate} onChange={refreshed}/>
      </div>
    </div>
    <div id={id + "-insights"} role="tabpanel" aria-labelledby={id + "-insights-tab"} hidden={view !== "insights"} tabIndex={0}>
      {view === "insights" && <JournalInsights summary={summary.data} range={range} today={today} onRange={setRange} onNavigate={navigate} error={summary.isError} onRetry={() => void summary.refetch()}/>}
    </div>
  </div>;
}
