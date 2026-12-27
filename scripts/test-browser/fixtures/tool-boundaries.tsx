import * as React from "react";
import type {
  MockToolRun,
  TodoToolRun,
  TodoWindow,
} from "../../../src/app/(workspace)/ask/_ask/ask-tool-panels";
export type { MockToolRun, TodoToolRun, TodoWindow };

/** Assertions inspect the AskView-owned run at its existing tool boundary. */
export function TodoToolPanel({
  run,
  onBusyChange,
  onDirtyChange,
}: {
  run: TodoToolRun | null;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  React.useEffect(() => {
    window.qaState.todoRun = run
      ? { prompt: run.prompt, date: run.date, endDate: run.endDate }
      : null;
  }, [run]);
  const recordDirty = (dirty: boolean) => {
    window.qaState.toolDirty = dirty;
    onDirtyChange(dirty);
  };
  if (!run) {
    return (
      <div data-qa-tool-boundary="todo">
        <button type="button" onClick={() => recordDirty(true)}>
          Mark synthetic review dirty
        </button>
      </div>
    );
  }
  return (
    <section data-qa-tool-boundary="todo" aria-label="Synthetic tool-run boundary">
      <output data-qa-todo-run>{`${run.prompt}|${run.date}|${run.endDate}`}</output>
      <button
        type="button"
        onClick={() => {
          const signal = run.signal;
          if (!signal)
            throw new Error("The synthetic Todo Stop check requires an existing abort signal");
          window.qaState.toolStarts++;
          onBusyChange(true);
          signal.addEventListener(
            "abort",
            () => {
              window.qaState.toolAborts++;
              onBusyChange(false);
              recordDirty(false);
            },
            { once: true },
          );
        }}
      >
        Begin synthetic tool work
      </button>
    </section>
  );
}

export function MockToolPanel({ run }: { run: MockToolRun | null }) {
  return run ? <output data-qa-mock-run>{run.text}</output> : null;
}
