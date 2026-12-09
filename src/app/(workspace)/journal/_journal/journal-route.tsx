"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { SegmentedControl } from "@/components/segmented-control";
import { Skeleton } from "@/components/skeleton";
import { isIsoDate, istDateKey } from "@/lib/format";
import {
  journalDayOptions,
  journalSummaryOptions,
  journalKeys,
} from "@/lib/queries/journal";
import { JournalEditor } from "./journal-editor";
import { JournalInsights } from "./journal-insights";
import { JournalRail } from "./journal-rail";
import styles from "./journal.module.css";

type View = "write" | "insights";

const VIEW_OPTIONS = [
  { value: "write", label: "Write" },
  { value: "insights", label: "Insights" },
];

export function JournalRoute({
  initialDate,
  today: serverToday,
}: {
  initialDate: string;
  today: string;
}) {
  const id = useId();
  const [view, setView] = useState<View>("write");
  const [today, setToday] = useState(serverToday);
  const [date, setDate] = useState(initialDate);
  const [range, setRange] = useState(30);
  const [guard, setGuard] = useState<(() => boolean) | null>(null);

  const day = useQuery(journalDayOptions(date));
  const summary = useQuery(journalSummaryOptions(range));
  const client = useQueryClient();

  const updateGuard = useCallback(
    (value: (() => boolean) | null) => setGuard(() => value),
    [],
  );

  useEffect(() => {
    const timer = setInterval(() => setToday(istDateKey(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const pop = () => {
      const target =
        new URLSearchParams(location.search).get("date") ??
        istDateKey(new Date());
      if (guard && !guard()) {
        history.pushState(null, "", "/journal?date=" + date);
        return;
      }
      setDate(
        isIsoDate(target) && target <= istDateKey(new Date())
          ? target
          : istDateKey(new Date()),
      );
      setView("write");
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [date, guard]);

  const navigate = (next: string) => {
    if (!isIsoDate(next) || next > today || (next !== date && guard && !guard()))
      return;
    if (next !== date) {
      setDate(next);
      history.pushState(null, "", "/journal?date=" + next);
    }
    if (view !== "write") {
      setView("write");
    }
  };

  const refreshed = useCallback(() => {
    void client.invalidateQueries({ queryKey: journalKeys.all });
  }, [client]);

  const railNode = (
    <JournalRail
      date={date}
      today={today}
      summary={summary.data}
      error={summary.isError}
      onNavigate={navigate}
      onChange={refreshed}
    />
  );

  return (
    <div className={styles.workspace}>
      <header className={styles.masthead}>
        <div className={styles.mastheadTitle}>
          <h1>Journal</h1>
          <div className={styles.mastheadMeta}>
            <details className={styles.privacy}>
              <summary>
                <Icon name="lock" size={13} />
                <span>Private &amp; encrypted</span>
                <span className={styles.privacyChevron} aria-hidden="true">
                  <Icon name="chevronDown" size={13} />
                </span>
              </summary>
              <div className={styles.privacyContent}>
                <p>
                  Your writing, answers, mood, rating and letters are never sent
                  to AI. Only a generic daily-question intent is sent.
                </p>
                <p>
                  Stored content is account-encrypted. The application server
                  can decrypt it after sign-in; this is not end-to-end
                  encryption.
                </p>
              </div>
            </details>
            <span aria-hidden="true" className={styles.metaDot}>
              ·
            </span>
            <span>A quiet record, at your own pace</span>
          </div>
        </div>

        <div className={styles.mastheadControls}>
          <SegmentedControl
            label="Journal views"
            size="md"
            radius="rounded"
            options={VIEW_OPTIONS}
            value={view}
            onValueChange={(next) => setView(next as View)}
          />
        </div>
      </header>

      <div
        id={`${id}-write`}
        role="tabpanel"
        aria-label="Write"
        hidden={view !== "write"}
        tabIndex={0}
      >
        {day.isPending ? (
          <div className={styles.writingLayout} aria-label="Opening journal">
            <div className={styles.dayLoading}>
              <Skeleton height={520} />
              <Skeleton height={68} />
            </div>
            <div className={styles.dayLoading}>
              <Skeleton height={240} />
              <Skeleton height={200} />
              <Skeleton height={220} />
            </div>
          </div>
        ) : day.isError && !day.data ? (
          <div className={styles.writingLayout}>
            <div role="alert" className={styles.readError}>
              <h2>Your journal could not be opened</h2>
              <p>
                {day.error instanceof Error
                  ? day.error.message
                  : "Please retry."}
              </p>
              <Button className="mt-4" onClick={() => void day.refetch()}>
                Retry
              </Button>
            </div>
            <div className={styles.dossierColumn}>{railNode}</div>
          </div>
        ) : (
          day.data && (
            <JournalEditor
              key={date}
              day={day.data}
              today={today}
              onSaved={refreshed}
              onGuardChange={updateGuard}
              onNavigate={navigate}
              rail={railNode}
            />
          )
        )}
      </div>

      <div
        id={`${id}-insights`}
        role="tabpanel"
        aria-label="Insights"
        hidden={view !== "insights"}
        tabIndex={0}
      >
        {view === "insights" && (
          <JournalInsights
            summary={summary.data}
            range={range}
            today={today}
            onRange={setRange}
            onNavigate={navigate}
            error={summary.isError}
            onRetry={() => void summary.refetch()}
          />
        )}
      </div>
    </div>
  );
}
