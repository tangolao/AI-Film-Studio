import { useEffect, useId, useRef } from "react";
import { goToHistory, setHistoryLimit } from "../../history/history";
import { useHistory } from "../../store/useHistoryStore";
import { historyLimits, usePreferences } from "../../store/usePreferencesStore";
import CommandButton from "../controls/CommandButton";

/** Lists the undo steps. A click goes back or forward to that step. */
export default function HistoryPanel() {
  const entries = useHistory((state) => state.entries);
  const position = useHistory((state) => state.position);
  const limit = usePreferences((state) => state.historyLimit);
  const list = useRef<HTMLOListElement>(null);
  const limitId = useId();

  useEffect(() => {
    list.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [position, entries]);

  const steps = [{ id: 0, label: "Project opened" }, ...entries];

  return (
    <div className="history">
      <div className="button-group">
        <CommandButton id="edit.undo" text="Undo" />
        <CommandButton id="edit.redo" text="Redo" />
      </div>
      <ol ref={list} className="history-list">
        {steps.map(({ id, label }, index) => (
          <li key={id}>
            <button
              type="button"
              aria-current={index === position ? "step" : undefined}
              data-undone={index > position || undefined}
              title={label}
              onClick={() => goToHistory(index)}
            >
              {label}
            </button>
          </li>
        ))}
      </ol>
      <div className="history-limit">
        <label htmlFor={limitId}>Steps to keep</label>
        <select
          id={limitId}
          value={limit}
          onChange={(event) => setHistoryLimit(Number(event.target.value))}
        >
          {historyLimits.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
