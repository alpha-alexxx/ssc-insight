import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { shiftDay } from "@/features/journal/dates";
import { useJournal } from "./use-journal-workspace";

/**
 * Letter draft editor with a two-step seal confirmation.
 *
 * Sealing is irreversible from the UI because the saved letter remains closed
 * until its opening date.
 */
export function LetterComposer() {
  const { letter, setLetter, seal: send, busy, today } = useJournal();
  const [confirm, setConfirm] = useState(false);
  function seal() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    void send();
  }
  return (
    <div className="stack">
      <Input
        label="Title"
        value={letter.title}
        maxLength={80}
        onChange={(event) => {
          setConfirm(false);
          setLetter({ ...letter, title: event.target.value });
        }}
      />
      <label>
        Letter
        <textarea
          className="stationery"
          value={letter.letter}
          placeholder="Dear future me…"
          rows={7}
          maxLength={10000}
          onChange={(event) => {
            setConfirm(false);
            setLetter({ ...letter, letter: event.target.value });
          }}
        />
      </label>
      <label>
        Open on
        <input
          className="date-field"
          type="date"
          min={shiftDay(today, 1)}
          value={letter.opensOn}
          onChange={(event) => {
            setConfirm(false);
            setLetter({ ...letter, opensOn: event.target.value });
          }}
        />
      </label>
      {confirm && <p>Once sealed, the letter stays closed until its opening date.</p>}
      <Button disabled={busy || !letter.letter.trim() || letter.opensOn <= today} onClick={seal}>
        {confirm ? "Confirm seal" : "Seal letter"}
      </Button>
    </div>
  );
}
