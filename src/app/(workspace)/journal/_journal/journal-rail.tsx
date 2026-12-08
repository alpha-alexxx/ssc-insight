"use client";
import { useIsMobile } from "@/hooks/use-mobile";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { longDate, shortDate } from "@/lib/format";
import { capsuleIsDue, type CapsuleSummary, type JournalSummary } from "@/lib/journal/core";
import styles from "./journal.module.css";

export function JournalRail({ date, today, summary, onNavigate, onChange, error }: {
  date: string; today: string; summary?: JournalSummary; onNavigate: (date: string) => void;
  onChange: () => void; error: boolean;
}) {
  const mobile = useIsMobile();
  return <aside className={styles.rail} aria-label="Dates and memories">
    <details open={!mobile} className={styles.railDisclosure}>
      <summary className={styles.railSummary}>Dates &amp; memories <Icon name="chevronDown" size={16}/></summary>
      <div className={styles.railContent}>
        <section><h3 className={styles.railTitle}><Icon name="calendar" size={16}/>Find a day</h3>
          <label htmlFor="journal-date" className={styles.dateLabel}>Journal date · IST</label>
          <input id="journal-date" className={styles.dateInput} type="date" value={date} max={today} onChange={event => { if(event.target.value) onNavigate(event.target.value); }}/>
          {date !== today && <button type="button" className={styles.textAction} onClick={() => onNavigate(today)}>Back to today</button>}
        </section>
        <section><h3 className={styles.railTitle}><Icon name="history" size={16}/>On this day</h3>
          {summary?.memories.length ? <div className="mt-3 space-y-1">{summary.memories.map(memory => <button type="button" key={memory} className={styles.memoryLink} onClick={() => onNavigate(memory)}><span>{longDate(memory)}</span><Icon name="chevronRight" size={14}/></button>)}</div> : <p className={styles.railCaption}>{error ? "Memories could not be loaded." : "Your entries from previous years will appear here, ready when you are."}</p>}
        </section>
        <section><h3 className={styles.railTitle}><Icon name="mail" size={16}/>Your letters</h3>
          {summary?.capsules.length ? <div className="mt-4 space-y-4">{summary.capsules.map(capsule => <CapsuleReader key={capsule.id} capsule={capsule} today={today} onChange={onChange}/>)}</div> : <p className={styles.railCaption}>{error ? "Letters could not be loaded." : "A few words for another day. Seal a letter below your entry."}</p>}
        </section>
        <p className={styles.railNote}>No streaks. No catching up.<br/>This space moves at your pace.</p>
      </div>
    </details>
  </aside>;
}
function CapsuleReader({ capsule, today, onChange }: { capsule: CapsuleSummary; today: string; onChange: () => void }) {
  const [letter, setLetter] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const open = async () => {
    setBusy(true); setError("");
    try { const result = await api<{letter:string}>("/api/journal/capsules", {method:"PUT",body:JSON.stringify({id:capsule.id})}); setLetter(result.letter); onChange(); }
    catch { setError("The letter could not be opened. Please retry."); } finally {setBusy(false);}
  };
  const remove = async () => {
    if (!window.confirm("Move this letter to Trash? You can restore it for 15 days.")) return;
    setBusy(true);
    try { await api("/api/journal/capsules",{method:"DELETE",body:JSON.stringify({id:capsule.id})}); setLetter(null); onChange(); } catch {setError("The letter could not be moved. Please retry.");} finally {setBusy(false);}
  };
  return <div className={styles.capsuleItem}><p className="text-xs font-medium">From {shortDate(capsule.date)}</p><p className="mt-1 text-[11px] text-muted-foreground">{capsuleIsDue(capsule.opensOn,today) ? "Ready to open" : "Sealed until " + longDate(capsule.opensOn)}</p>
    {capsuleIsDue(capsule.opensOn,today) && <Button size="sm" variant="ghost" disabled={busy} onClick={() => letter === null ? void open() : setLetter(null)} className="mt-2">{letter === null ? "Open letter" : "Close letter"}</Button>}
    {letter !== null && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{letter}</p>}
    <button type="button" disabled={busy} className="mt-2 block text-[11px] text-muted-foreground underline underline-offset-4" onClick={() => void remove()}>Move to Trash</button>
    {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
  </div>;
}
